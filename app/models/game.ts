import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import User from './user.js'
import GamePlayer from './game_player.js'
import GameCard from './game_card.js'

export type GameStatus = 'waiting' | 'in_progress' | 'finished'

export interface Card {
  suit: 'hearts' | 'diamonds' | 'clubs' | 'spades'
  rank: string
  value: number
}

export default class Game extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare code: string

  @column()
  declare hostId: number

  @column()
  declare status: GameStatus

  @column()
  declare maxPlayers: number

  @column()
  declare currentTurnPlayerId: number | null

  @column({
    prepare: (value: Card[]) => JSON.stringify(value),
    consume: (value: string) => JSON.parse(value || '[]'),
  })
  declare deck: Card[]

  @column({
    prepare: (value: Card[]) => JSON.stringify(value),
    consume: (value: string) => JSON.parse(value || '[]'),
  })
  declare usedCards: Card[]

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @column.dateTime()
  declare startedAt: DateTime | null

  @column.dateTime()
  declare finishedAt: DateTime | null

  @belongsTo(() => User, {
    foreignKey: 'hostId',
  })
  declare host: BelongsTo<typeof User>

  @hasMany(() => GamePlayer)
  declare players: HasMany<typeof GamePlayer>

  @hasMany(() => GameCard)
  declare cards: HasMany<typeof GameCard>
}