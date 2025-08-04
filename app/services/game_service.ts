import Game from '#models/game'
import GamePlayer from '#models/game_player'
import CardService from './card_service.js'
import SocketService from './socket_service.js'
import { DateTime } from 'luxon'

class GameService {
  /**
   * Generar código único de partida
   */
  private generateGameCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let result = ''
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    return result
  }

  /**
   * Crear una nueva partida
   */
  async createGame(hostId: number): Promise<Game> {
    // Verificar que el usuario no tenga otra partida activa como host
    const existingGame = await Game.query()
      .where('host_id', hostId)
      .whereIn('status', ['waiting', 'in_progress'])
      .first()

    if (existingGame) {
      throw new Error('Ya tienes una partida activa')
    }

    let code = this.generateGameCode()
    
    // Asegurar que el código sea único
    while (await Game.findBy('code', code)) {
      code = this.generateGameCode()
    }

    const game = await Game.create({
      code,
      hostId,
      status: 'waiting',
      maxPlayers: 4,
      deck: CardService.createDeck(),
      usedCards: []
    })

    await game.load('host')
    return game
  }

  /**
   * Unirse a una partida
   */
  async joinGame(gameCode: string, userId: number): Promise<GamePlayer> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    // 🔧 VALIDACIÓN CRÍTICA: El anfitrión nunca puede ser jugador
    if (game.hostId === userId) {
      throw new Error('El anfitrión no puede unirse como jugador')
    }

    if (game.status !== 'waiting') {
      throw new Error('La partida ya ha comenzado o terminado')
    }

    // Verificar si ya está en la partida
    const existingPlayer = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', userId)
      .first()

    if (existingPlayer) {
      throw new Error('Ya estás en esta partida')
    }

    // Verificar capacidad
    const currentPlayers = await GamePlayer.query()
      .where('game_id', game.id)
      .where('has_abandoned', false)

    if (currentPlayers.length >= game.maxPlayers) {
      throw new Error('La partida está llena')
    }

    const gamePlayer = await GamePlayer.create({
      gameId: game.id,
      userId,
      cards: [],
      totalPoints: 0,
      hasFinishedTurn: false,
      hasAbandoned: false,
      status: 'active',
      joinedAt: DateTime.now()
    })

    await gamePlayer.load('user')

    // Notificar a todos en la partida
    SocketService.emitToGame(gameCode, 'player_joined', {
      player: {
        id: gamePlayer.userId,
        fullName: gamePlayer.user.fullName,
        email: gamePlayer.user.email
      },
      totalPlayers: currentPlayers.length + 1
    })

    return gamePlayer
  }

  /**
   * Iniciar partida
   */
  async startGame(gameCode: string, hostId: number): Promise<Game> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    if (game.hostId !== hostId) {
      throw new Error('Solo el anfitrión puede iniciar la partida')
    }

    if (game.status !== 'waiting') {
      throw new Error('La partida ya ha comenzado o terminado')
    }

    let players = await GamePlayer.query()
      .where('game_id', game.id)
      .where('has_abandoned', false)
      .preload('user')

    if (players.length < 1) { // Permitir que solo el anfitrión juegue para pruebas
      throw new Error('Se necesita mínimo 1 jugador para iniciar')
    }

    // Barajar jugadores para orden aleatorio
    const shuffledPlayers = players.sort(() => Math.random() - 0.5)
    for (let i = 0; i < shuffledPlayers.length; i++) {
      shuffledPlayers[i].turnOrder = i + 1
      await shuffledPlayers[i].save()
    }

    // Actualizar estado del juego
    game.status = 'in_progress'
    game.startedAt = DateTime.now()
    game.currentTurnPlayerId = shuffledPlayers[0].userId
    await game.save()

    // 🔧 DAR PRIMERA CARTA A CADA JUGADOR
    for (const player of shuffledPlayers) {
      await this.dealCardToPlayer(game.id, player.userId)
    }

    // Recargar datos actualizados
    await game.load('host')
    await game.load('players', (query) => {
      query.preload('user').where('has_abandoned', false).orderBy('turn_order')
    })

    // 🔧 NOTIFICAR INICIO CON DATOS ESPECÍFICOS SEGÚN PERMISOS
    await this.notifyGameStarted(game)

    return game
  }

  /**
   * 🔧 NUEVO: Notificar inicio de partida con permisos específicos
   */
  private async notifyGameStarted(game: Game): Promise<void> {
    // Cargar host completo
    await game.load('host')

    // Notificar a cada jugador individualmente con sus datos específicos
    for (const player of game.players) {
      const isHost = player.userId === game.hostId
      
      // Preparar datos específicos para este jugador
      const playersDataForUser = game.players.map(p => ({
        id: p.userId,
        fullName: p.user.fullName,
        email: p.user.email,
        turnOrder: p.turnOrder,
        totalPoints: p.totalPoints,
        currentCards: p.cards.length,
        status: p.status,
        cardRequestStatus: p.cardRequestStatus,
        hasFinishedTurn: p.hasFinishedTurn,
        // 🔧 CARTAS SEGÚN PERMISOS
        cards: (isHost || p.userId === player.userId) ? p.cards : [],
        hiddenCards: (isHost || p.userId === player.userId) ? 0 : p.cards.length,
        canSeeCards: (isHost || p.userId === player.userId)
      }))

      SocketService.emitToUser(player.userId, 'game_started', {
        game: {
          id: game.id,
          code: game.code,
          status: game.status,
          currentTurnPlayerId: game.currentTurnPlayerId,
          host: {
            id: game.host.id,
            fullName: game.host.fullName,
            email: game.host.email
          },
          players: playersDataForUser
        },
        userPermissions: {
          isHost: isHost,
          isPlayer: true,
          canSeeAllCards: isHost,
          userId: player.userId
        },
        message: isHost ? 
          'Partida iniciada como anfitrión. Puedes ver todas las cartas.' : 
          'Partida iniciada. Es tu turno!'
      })
    }
  }

  /**
   * 🔧 ACTUALIZAR: Dar carta con notificaciones específicas según permisos
   */
  async dealCardToPlayer(gameId: number, playerId: number): Promise<void> {
    const game = await Game.find(gameId)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    const player = await GamePlayer.query()
      .where('game_id', gameId)
      .where('user_id', playerId)
      .preload('user')
      .first()

    if (!player) {
      throw new Error('Jugador no encontrado en la partida')
    }

    const { card, remainingDeck } = CardService.drawCard(game.deck)
    if (!card) {
      throw new Error('No hay más cartas en el mazo')
    }

    // Actualizar cartas del jugador
    const updatedCards = [...player.cards, card]
    player.cards = updatedCards
    player.totalPoints = CardService.calculateHandTotal(updatedCards)
    await player.save()

    // Actualizar mazo del juego
    game.deck = remainingDeck
    game.usedCards = [...game.usedCards, card]
    await game.save()

    // 🔧 VERIFICAR SI EL JUGADOR SE PASÓ DE 21
    if (player.totalPoints > 21) {
      await this.handlePlayerBust(player, game.code)
      return
    }

    // 🔧 NOTIFICACIÓN AL JUGADOR QUE RECIBIÓ LA CARTA (CON CARTA ESPECÍFICA)
    SocketService.emitToUser(playerId, 'card_received', {
      card: card,  // 🃏 Carta específica
      totalPoints: player.totalPoints,
      cardCount: updatedCards.length,
      allCards: updatedCards,  // 🃏 Todas sus cartas actualizadas
      playerId: playerId,
      message: `Recibiste: ${card.rank} de ${card.suit}`
    })

    // 🔧 NOTIFICACIÓN AL ANFITRIÓN (CON CARTA ESPECÍFICA)
    if (game.hostId !== playerId) {
      SocketService.emitToUser(game.hostId, 'player_received_card_host', {
        playerId: playerId,
        playerName: player.user.fullName,
        card: card,  // 🃏 Anfitrión ve la carta específica
        totalPoints: player.totalPoints,
        cardCount: updatedCards.length,
        allCards: updatedCards,  // 🃏 Todas las cartas del jugador
        message: `${player.user.fullName} recibió: ${card.rank} de ${card.suit}`
      })
    }

    // 🔧 NOTIFICACIÓN A OTROS JUGADORES (SIN MOSTRAR LA CARTA)
    const allPlayers = await GamePlayer.query()
      .where('game_id', gameId)
      .where('has_abandoned', false)
      .where('user_id', '!=', playerId)
      .where('user_id', '!=', game.hostId)

    for (const otherPlayer of allPlayers) {
      SocketService.emitToUser(otherPlayer.userId, 'player_received_card_others', {
        playerId: playerId,
        playerName: player.user.fullName,
        cardCount: updatedCards.length,
        totalPoints: null,  // 🚫 No mostrar puntos a otros jugadores
        hiddenCards: updatedCards.length,
        message: `${player.user.fullName} recibió una carta`
      })
    }
  }

  /**
   * 🔧 ÚNICO: Manejar cuando un jugador se pasa de 21
   */
  private async handlePlayerBust(player: GamePlayer, gameCode: string): Promise<void> {
    player.hasFinishedTurn = true
    player.status = 'finished'  // 🔧 CAMBIO: usar 'finished' en lugar de 'bust'
    player.cardRequestStatus = 'none'
    await player.save()

    // Notificar que el jugador se pasó
    SocketService.emitToGame(gameCode, 'player_bust', {
      playerId: player.userId,
      playerName: player.user.fullName,
      totalPoints: player.totalPoints,
      message: `${player.user.fullName} se pasó de 21 puntos (${player.totalPoints})`
    })

    // Notificar específicamente al jugador que se pasó
    SocketService.emitToUser(player.userId, 'you_are_bust', {
      totalPoints: player.totalPoints,
      message: `Te pasaste de 21 puntos. Tu turno terminó automáticamente.`,
      mustFinishTurn: true
    })

    // Pasar automáticamente al siguiente turno
    const game = await Game.find(player.gameId)
    if (game) {
      await this.nextTurn(game)
    }
  }

  /**
   * Pedir carta (CON VALIDACIONES ROBUSTAS)
   */
  async requestCard(gameCode: string, playerId: number): Promise<void> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    if (game.status !== 'in_progress') {
      throw new Error('La partida no está en progreso')
    }

    if (game.currentTurnPlayerId !== playerId) {
      throw new Error('No es tu turno')
    }

    const player = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', playerId)
      .preload('user')
      .first()

    if (!player || player.hasFinishedTurn || player.hasAbandoned) {
      throw new Error('No puedes pedir cartas')
    }

    // 🔒 VALIDACIÓN: No puede pedir carta si ya tiene una solicitud pendiente
    if (player.cardRequestStatus === 'pending') {
      throw new Error('Ya tienes una solicitud de carta pendiente. Espera la respuesta del anfitrión.')
    }

    // 🔒 VALIDACIÓN: Verificar si puede pedir más cartas (máximo 21 puntos)
    if (!CardService.canRequestCard(player.cards)) {
      throw new Error('No puedes pedir más cartas')
    }

    // 🔒 VALIDACIÓN: Verificar límite de tiempo entre solicitudes (opcional)
    if (player.cardRequestAt && player.cardRequestStatus === 'rejected') {
      const timeSinceLastRequest = DateTime.now().diff(player.cardRequestAt, 'seconds').seconds
      if (timeSinceLastRequest < 5) { // 5 segundos de espera después de rechazo
        throw new Error('Debes esperar antes de hacer otra solicitud')
      }
    }

    // Actualizar estado de solicitud
    player.cardRequestStatus = 'pending'
    player.cardRequestAt = DateTime.now()
    await player.save()

    // Notificar al host
    SocketService.emitToUser(game.hostId, 'card_request_received', {
      gameCode: game.code,
      player: {
        id: player.userId,
        fullName: player.user.fullName,
        currentCards: player.cards.length,
        totalPoints: player.totalPoints,
        requestAt: player.cardRequestAt
      },
      message: `${player.user.fullName} solicita una carta`
    })

    // Notificar al jugador que su solicitud fue enviada
    SocketService.emitToUser(playerId, 'card_request_sent', {
      message: 'Solicitud de carta enviada al anfitrión. Espera su respuesta.',
      status: 'pending'
    })
  }

  /**
   * Host aprueba la carta solicitada (CON VALIDACIONES ROBUSTAS)
   */
  async approveCardRequest(gameCode: string, hostId: number, playerId: number): Promise<any> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    if (game.hostId !== hostId) {
      throw new Error('Solo el anfitrión puede aprobar cartas')
    }

    if (game.status !== 'in_progress') {
      throw new Error('La partida no está en progreso')
    }

    if (game.currentTurnPlayerId !== playerId) {
      throw new Error('No es el turno de este jugador')
    }

    const player = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', playerId)
      .preload('user')
      .first()

    if (!player || player.hasFinishedTurn || player.hasAbandoned) {
      throw new Error('Este jugador no puede recibir cartas')
    }

    if (player.cardRequestStatus !== 'pending') {
      throw new Error('No hay solicitud de carta pendiente para este jugador')
    }

    if (!CardService.canRequestCard(player.cards)) {
      throw new Error('Este jugador no puede recibir más cartas')
    }

    // Verificar límite de tiempo de la solicitud
    if (player.cardRequestAt) {
      const timeSinceRequest = DateTime.now().diff(player.cardRequestAt, 'minutes').minutes
      if (timeSinceRequest > 5) {
        player.cardRequestStatus = 'none'
        await player.save()
        throw new Error('La solicitud de carta ha expirado')
      }
    }

    // 🔧 OBTENER LA CARTA ANTES DE DARLA
    const { card } = CardService.drawCard(game.deck)
    if (!card) {
      throw new Error('No hay más cartas en el mazo')
    }

    // Dar la carta
    await this.dealCardToPlayer(game.id, playerId)

    // Actualizar estado de solicitud
    player.cardRequestStatus = 'approved'
    await player.save()

    // Recargar jugador con datos actualizados
    await player.refresh()

    // 🔧 RETORNAR DATOS PARA EL CONTROLLER
    return {
      card: card,
      player: {
        id: player.userId,
        fullName: player.user.fullName,
        totalPoints: player.totalPoints,
        cards: player.cards,
        cardCount: player.cards.length
      },
      game: await this.getGameWithPermissions(game.id, hostId)
    }
  }

  /**
   * 🔧 NUEVO: Obtener juego con permisos para respuestas de API
   */
  private async getGameWithPermissions(gameId: number, userId: number): Promise<any> {
    const game = await Game.query()
      .where('id', gameId)
      .preload('host')
      .preload('players', (query) => {
        query.preload('user').where('has_abandoned', false).orderBy('turn_order')
      })
      .first()

    if (!game) return null

    const isHost = game.hostId === userId

    return {
      id: game.id,
      code: game.code,
      status: game.status,
      currentTurnPlayerId: game.currentTurnPlayerId,
      host: {
        id: game.host.id,
        fullName: game.host.fullName,
        email: game.host.email
      },
      players: game.players.map(p => ({
        id: p.userId,
        fullName: p.user.fullName,
        email: p.user.email,
        turnOrder: p.turnOrder,
        totalPoints: p.totalPoints,
        currentCards: p.cards.length,
        status: p.status,
        cardRequestStatus: p.cardRequestStatus,
        hasFinishedTurn: p.hasFinishedTurn,
        // 🔧 CARTAS SEGÚN PERMISOS
        cards: (isHost || p.userId === userId) ? p.cards : [],
        hiddenCards: (isHost || p.userId === userId) ? 0 : p.cards.length,
        canSeeCards: (isHost || p.userId === userId)
      }))
    }
  }

  /**
   * 🔧 NUEVO: Rechazar carta solicitada (CON VALIDACIONES ROBUSTAS)
   */
  async rejectCardRequest(gameCode: string, hostId: number, playerId: number): Promise<void> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    if (game.hostId !== hostId) {
      throw new Error('Solo el anfitrión puede rechazar cartas')
    }

    if (game.status !== 'in_progress') {
      throw new Error('La partida no está en progreso')
    }

    const player = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', playerId)
      .preload('user')
      .first()

    if (!player) {
      throw new Error('Jugador no encontrado')
    }

    // 🔒 VALIDACIÓN: Solo se puede rechazar si hay una solicitud pendiente
    if (player.cardRequestStatus !== 'pending') {
      throw new Error('No hay solicitud de carta pendiente para este jugador')
    }

    // Actualizar estado de solicitud
    player.cardRequestStatus = 'rejected'
    await player.save()

    // Notificar que la carta fue rechazada
    SocketService.emitToUser(playerId, 'card_request_rejected', {
      message: 'Tu solicitud de carta fue rechazada por el anfitrión. Debes terminar tu turno.',
      canRequestAgain: false
    })

    SocketService.emitToGame(gameCode, 'card_request_rejected_public', {
      playerId,
      playerName: player.user.fullName,
      message: `La solicitud de carta de ${player.user.fullName} fue rechazada`
    })
  }

  /**
   * NUEVO: Pasar al siguiente turno
   */
  private async nextTurn(game: Game): Promise<void> {
    const players = await GamePlayer.query()
      .where('game_id', game.id)
      .where('has_abandoned', false)
      .where('has_finished_turn', false)
      .orderBy('turn_order')

    if (players.length === 0) {
      // No hay más jugadores activos, terminar partida
      await this.finishGame(game)
      return
    }

    // Encontrar el siguiente jugador
    const currentIndex = players.findIndex(p => p.userId === game.currentTurnPlayerId)
    const nextIndex = (currentIndex + 1) % players.length
    
    game.currentTurnPlayerId = players[nextIndex].userId
    await game.save()

    // Notificar cambio de turno
    SocketService.emitToGame(game.code, 'turn_changed', {
      currentPlayerId: game.currentTurnPlayerId,
      currentPlayerName: players[nextIndex].user?.fullName || 'Jugador',
      message: `Es el turno de ${players[nextIndex].user?.fullName || 'Jugador'}`
    })
  }

  /**
   * Terminar turno (RESETEAR ESTADO DE SOLICITUD)
   */
  async finishTurn(gameCode: string, playerId: number): Promise<void> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    if (game.status !== 'in_progress') {
      throw new Error('La partida no está en progreso')
    }

    if (game.currentTurnPlayerId !== playerId) {
      throw new Error('No es tu turno')
    }

    const player = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', playerId)
      .preload('user')
      .first()

    if (!player || player.hasAbandoned) {
      throw new Error('No puedes terminar el turno')
    }

    // 🔒 RESETEAR estado de solicitud de carta
    player.hasFinishedTurn = true
    player.cardRequestStatus = 'none'
    player.cardRequestAt = null
    await player.save()

    // Pasar al siguiente jugador
    await this.nextTurn(game)

    SocketService.emitToGame(gameCode, 'turn_finished', {
      playerId,
      playerName: player.user.fullName,
      nextPlayerId: game.currentTurnPlayerId,
      message: `${player.user.fullName} terminó su turno`
    })

    // Verificar si todos terminaron
    const allPlayersFinished = await this.checkAllPlayersFinished(game.id)
    if (allPlayersFinished) {
      await this.finishGame(game)
    }
  }

  /**
   * NUEVO: Verificar si todos los jugadores han terminado
   */
  private async checkAllPlayersFinished(gameId: number): Promise<boolean> {
    const activePlayers = await GamePlayer.query()
      .where('game_id', gameId)
      .where('has_abandoned', false)

    return activePlayers.every(p => p.hasFinishedTurn)
  }

  /**
   * NUEVO: Finalizar partida y determinar ganador
   */
  private async finishGame(game: Game): Promise<void> {
    game.status = 'finished'
    game.finishedAt = DateTime.now()
    await game.save()

    // Determinar ganador
    const winner = await this.determineWinner(game.id)

    SocketService.emitToGame(game.code, 'game_finished', {
      winner: winner ? {
        id: winner.userId,
        fullName: winner.user.fullName,
        totalPoints: winner.totalPoints
      } : null,
      finalResults: await this.getFinalResults(game.id),
      message: winner ? 
        `¡${winner.user.fullName} ganó la partida con ${winner.totalPoints} puntos!` : 
        'Partida terminada sin ganador'
    })
  }

  /**
   * NUEVO: Determinar el ganador de la partida
   */
  private async determineWinner(gameId: number): Promise<GamePlayer | null> {
    const players = await GamePlayer.query()
      .where('game_id', gameId)
      .where('has_abandoned', false)
      .preload('user')

    // Filtrar jugadores que no se pasaron de 21
    const validPlayers = players.filter(p => p.totalPoints <= 21)
    
    if (validPlayers.length === 0) {
      return null // Todos se pasaron
    }

    // Encontrar el jugador con más puntos sin pasarse de 21
    return validPlayers.reduce((winner, current) => 
      current.totalPoints > winner.totalPoints ? current : winner
    )
  }

  /**
   * NUEVO: Obtener resultados finales
   */
  private async getFinalResults(gameId: number) {
    const players = await GamePlayer.query()
      .where('game_id', gameId)
      .where('has_abandoned', false)
      .preload('user')
      .orderBy('total_points', 'desc')

    return players.map(p => ({
      id: p.userId,
      fullName: p.user.fullName,
      totalPoints: p.totalPoints,
      cards: p.cards,
      status: p.totalPoints > 21 ? 'bust' : 'valid',
      isWinner: p.totalPoints <= 21 && p.totalPoints === Math.max(...players.filter(pl => pl.totalPoints <= 21).map(pl => pl.totalPoints))
    }))
  }

  /**
   * Abandonar partida
   */
  async abandonGame(gameCode: string, playerId: number): Promise<void> {
    const game = await Game.findBy('code', gameCode)
    if (!game) {
      throw new Error('Partida no encontrada')
    }

    const player = await GamePlayer.query()
      .where('game_id', game.id)
      .where('user_id', playerId)
      .first()

    if (!player) {
      throw new Error('No estás en esta partida')
    }

    player.hasAbandoned = true
    player.status = 'abandoned'
    player.cardRequestStatus = 'none'
    await player.save()

    // Si era el turno del jugador que abandonó, pasar al siguiente
    if (game.currentTurnPlayerId === playerId && game.status === 'in_progress') {
      await this.nextTurn(game)
    }

    // Verificar si quedan jugadores activos
    const activePlayers = await GamePlayer.query()
      .where('game_id', game.id)
      .where('has_abandoned', false)

    if (activePlayers.length <= 1 && game.status === 'in_progress') {
      await this.finishGame(game)
    }

    SocketService.emitToGame(gameCode, 'player_abandoned', {
      playerId,
      nextPlayerId: game.currentTurnPlayerId
    })
  }
}

export default new GameService()