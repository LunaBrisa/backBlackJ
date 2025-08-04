import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Game from './game.js'
import User from './user.js'

export type PlayerStatus = 'active' | 'finished' | 'abandoned'
export type CardRequestStatus = 'none' | 'pending' | 'approved' | 'rejected'

export default class GamePlayer extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare gameId: number

  @column()
  declare userId: number

  @column({
    prepare: (value: any[]) => JSON.stringify(value),
    consume: (value: string) => JSON.parse(value || '[]'),
  })
  declare cards: any[]

  @column()
  declare totalPoints: number

  @column()
  declare hasFinishedTurn: boolean

  @column()
  declare hasAbandoned: boolean

  @column()
  declare turnOrder: number | null

  @column()
  declare status: PlayerStatus

  @column()
  declare cardRequestStatus: CardRequestStatus // 👈 NUEVO

  @column.dateTime()
  declare cardRequestAt: DateTime | null // 👈 NUEVO

  @column.dateTime()
  declare joinedAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Game)
  declare game: BelongsTo<typeof Game>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}