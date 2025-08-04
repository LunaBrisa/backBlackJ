import type { HttpContext } from '@adonisjs/core/http'
import GameService from '#services/game_service'
import Game from '#models/game'
import User from '#models/user'
import { createGameValidator, joinGameValidator, gameActionValidator, cardApprovalValidator } from '#validators/game'

export default class GamesController {
  /**
   * Crear nueva partida
   */
  async create({ auth, request, response }: HttpContext) {
    try {
      await request.validateUsing(createGameValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }
      
      const game = await GameService.createGame(user.id)

      return response.status(201).json({
        success: true,
        message: 'Partida creada exitosamente',
        data: {
          game: {
            id: game.id,
            code: game.code,
            status: game.status,
            maxPlayers: game.maxPlayers,
            host: {
              id: game.host.id,
              fullName: game.host.fullName
            }
          }
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Unirse a partida
   */
  async join({ auth, request, response }: HttpContext) {
    try {
      const { gameCode } = await request.validateUsing(joinGameValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      const gamePlayer = await GameService.joinGame(gameCode, user.id)

      return response.status(200).json({
        success: true,
        message: 'Te has unido a la partida exitosamente',
        data: {
          gamePlayer: {
            id: gamePlayer.id,
            gameId: gamePlayer.gameId,
            userId: gamePlayer.userId,
            status: gamePlayer.status
          }
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Iniciar partida
   */
  async start({ auth, request, response }: HttpContext) {
    try {
      const { gameCode } = await request.validateUsing(gameActionValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      const game = await GameService.startGame(gameCode, user.id)

      return response.status(200).json({
        success: true,
        message: 'Partida iniciada exitosamente',
        data: {
          game: {
            id: game.id,
            code: game.code,
            status: game.status,
            currentTurnPlayerId: game.currentTurnPlayerId
          }
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Pedir carta
   */
  async requestCard({ auth, request, response }: HttpContext) {
    try {
      const { gameCode } = await request.validateUsing(gameActionValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      await GameService.requestCard(gameCode, user.id)

      return response.status(200).json({
        success: true,
        message: 'Carta solicitada exitosamente',
        data: null
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Terminar turno
   */
  async finishTurn({ auth, request, response }: HttpContext) {
    try {
      const { gameCode } = await request.validateUsing(gameActionValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      await GameService.finishTurn(gameCode, user.id)

      return response.status(200).json({
        success: true,
        message: 'Turno terminado exitosamente',
        data: null
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Abandonar partida
   */
  async abandon({ auth, request, response }: HttpContext) {
    try {
      const { gameCode } = await request.validateUsing(gameActionValidator)
      const authUser = auth.user!
      
      // Cargar el usuario completo
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      await GameService.abandonGame(gameCode, user.id)

      return response.status(200).json({
        success: true,
        message: 'Has abandonado la partida',
        data: null
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * NUEVO: Host aprueba carta solicitada
   */
  async approveCard({ auth, request, response }: HttpContext) {
    try {
      const { gameCode, playerId } = await request.validateUsing(cardApprovalValidator)
      const authUser = auth.user!
      
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      const result = await GameService.approveCardRequest(gameCode, user.id, playerId)

      return response.status(200).json({
        success: true,
        message: 'Carta aprobada y entregada exitosamente',
        data: {
          card: result.card,
          player: result.player,
          game: result.game
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * NUEVO: Host rechaza carta solicitada
   */
  async rejectCard({ auth, request, response }: HttpContext) {
    try {
      const { gameCode, playerId } = await request.validateUsing(cardApprovalValidator)
      const authUser = auth.user!
      
      const user = await User.find(authUser.id)
      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      await GameService.rejectCardRequest(gameCode, user.id, playerId)

      return response.status(200).json({
        success: true,
        message: 'Solicitud de carta rechazada',
        data: null
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * 🔧 ÚNICO MÉTODO SHOW: Obtener información de partida CON PERMISOS DE CARTAS
   */
  async show({ params, auth, response }: HttpContext) {
    try {
      const gameCode = params.gameCode
      const authUser = auth.user!
      
      // Validar que el gameCode tenga el formato correcto
      if (!gameCode || gameCode.length !== 6) {
        return response.status(400).json({
          success: false,
          message: 'Código de partida inválido',
          data: null
        })
      }
      
      const game = await Game.query()
        .where('code', gameCode)
        .preload('host')
        .preload('players', (query) => {
          query.preload('user').where('has_abandoned', false).orderBy('turn_order', 'asc')
        })
        .first()

      if (!game) {
        return response.status(404).json({
          success: false,
          message: 'Partida no encontrada',
          data: null
        })
      }

      // 🔧 VERIFICAR PERMISOS DEL USUARIO
      const isHost = game.hostId === authUser.id
      const isPlayerInGame = game.players.some(p => p.userId === authUser.id)

      if (!isHost && !isPlayerInGame) {
        return response.status(403).json({
          success: false,
          message: 'No tienes permisos para ver esta partida',
          data: null
        })
      }

      // 🔧 CONSTRUIR DATOS DE JUGADORES CON PERMISOS DE CARTAS
      const playersData = game.players.map(player => {
        const basePlayerData = {
          id: player.userId,
          fullName: player.user.fullName,
          email: player.user.email,
          turnOrder: player.turnOrder,
          totalPoints: player.totalPoints,
          currentCards: player.cards.length,
          hasFinishedTurn: player.hasFinishedTurn,
          status: player.status,
          cardRequestStatus: player.cardRequestStatus,
          cardRequestAt: player.cardRequestAt
        }

        // 🔧 LÓGICA DE PERMISOS PARA CARTAS
        if (isHost) {
          // 🎯 ANFITRIÓN: Ve todas las cartas de todos
          return {
            ...basePlayerData,
            cards: player.cards,  // ✅ Cartas específicas visibles
            hiddenCards: 0,
            canSeeCards: true
          }
        } else if (player.userId === authUser.id) {
          // 👤 JUGADOR ACTUAL: Ve sus propias cartas
          return {
            ...basePlayerData,
            cards: player.cards,  // ✅ Sus cartas específicas
            hiddenCards: 0,
            canSeeCards: true
          }
        } else {
          // 👥 OTROS JUGADORES: Solo ve cantidad de cartas
          return {
            ...basePlayerData,
            cards: [],           // ❌ Sin cartas visibles
            hiddenCards: player.cards.length,  // ✅ Solo cantidad
            canSeeCards: false
          }
        }
      })

      // 🔧 ENCONTRAR DATOS DEL JUGADOR ACTUAL
      const currentPlayerData = isPlayerInGame ? 
        playersData.find(p => p.id === authUser.id) : null

      return response.status(200).json({
        success: true,
        message: 'Información de partida obtenida',
        data: {
          game: {
            id: game.id,
            code: game.code,
            status: game.status,
            maxPlayers: game.maxPlayers,
            currentTurnPlayerId: game.currentTurnPlayerId,
            host: {
              id: game.host.id,
              fullName: game.host.fullName,
              email: game.host.email
            },
            players: playersData
          },
          currentPlayer: currentPlayerData,
          userPermissions: {
            isHost,
            isPlayer: isPlayerInGame,
            canSeeAllCards: isHost,
            userId: authUser.id
          }
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }
}