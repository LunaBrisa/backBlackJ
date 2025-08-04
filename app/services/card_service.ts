import { type Card } from '#models/game'

class CardService {
  private suits: Array<'hearts' | 'diamonds' | 'clubs' | 'spades'> = [
    'hearts', 'diamonds', 'clubs', 'spades'
  ]
  private ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

  /**
   * Crear un mazo completo de cartas
   */
  createDeck(): Card[] {
    const deck: Card[] = []
    
    for (const suit of this.suits) {
      for (const rank of this.ranks) {
        deck.push({
          suit,
          rank,
          value: this.getCardValue(rank)
        })
      }
    }
    
    return this.shuffleDeck(deck)
  }

  /**
   * Obtener el valor de una carta según las reglas del juego
   */
  getCardValue(rank: string): number {
    switch (rank) {
      case 'A':
        return 1
      case 'J':
        return 11
      case 'Q':
        return 12
      case 'K':
        return 13
      default:
        return parseInt(rank)
    }
  }

  /**
   * Mezclar el mazo de cartas
   */
  shuffleDeck(deck: Card[]): Card[] {
    const shuffled = [...deck]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    return shuffled
  }

  /**
   * Calcular el total de puntos de una mano
   */
  calculateHandTotal(cards: Card[]): number {
    return cards.reduce((total, card) => total + card.value, 0)
  }

  /**
   * Verificar si una mano es válida (no excede 21 puntos)
   */
  isValidHand(cards: Card[]): boolean {
    return this.calculateHandTotal(cards) <= 21
  }

  /**
   * ACTUALIZADO: Determinar si un jugador puede pedir más cartas
   */
  canRequestCard(cards: Card[]): boolean {
    // Máximo 6 cartas (1 inicial + 5 adicionales)
    if (cards.length >= 6) {
      return false
    }
    
    // Si ya tiene 21 o más puntos, no puede pedir más
    const total = this.calculateHandTotal(cards)
    return total < 21
  }

  /**
   * Sacar una carta del mazo
   */
  drawCard(deck: Card[]): { card: Card | null, remainingDeck: Card[] } {
    if (deck.length === 0) {
      return { card: null, remainingDeck: deck }
    }
    
    const card = deck[0]
    const remainingDeck = deck.slice(1)
    
    return { card, remainingDeck }
  }

  /**
   * Determinar ganadores de una partida
   */
  determineWinners(players: Array<{ userId: number, cards: Card[], totalPoints: number, hasAbandoned: boolean }>): number[] {
    // Filtrar jugadores que no abandonaron
    const activePlayers = players.filter(player => !player.hasAbandoned)
    
    if (activePlayers.length === 0) {
      return []
    }

    // Filtrar jugadores con manos válidas (≤ 21)
    const validPlayers = activePlayers.filter(player => player.totalPoints <= 21)
    
    if (validPlayers.length === 0) {
      // Si nadie tiene una mano válida, gana quien esté más cerca de 21
      const closest = activePlayers.reduce((prev, current) => {
        const prevDiff = Math.abs(21 - prev.totalPoints)
        const currentDiff = Math.abs(21 - current.totalPoints)
        return currentDiff < prevDiff ? current : prev
      })
      return [closest.userId]
    }

    // Entre los jugadores válidos, gana quien tenga más puntos
    const maxPoints = Math.max(...validPlayers.map(p => p.totalPoints))
    const winners = validPlayers
      .filter(player => player.totalPoints === maxPoints)
      .map(player => player.userId)

    return winners
  }
}

export default new CardService()