import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'game_players'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.enum('card_request_status', ['none', 'pending', 'approved', 'rejected']).defaultTo('none')
      table.timestamp('card_request_at').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('card_request_status')
      table.dropColumn('card_request_at')
    })
  }
}