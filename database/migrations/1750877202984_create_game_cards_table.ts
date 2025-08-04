import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'game_cards'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('game_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('games')
        .onDelete('CASCADE')
      
      table
        .integer('player_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      
      table.string('suit', 10).notNullable() // hearts, diamonds, clubs, spades
      table.string('rank', 2).notNullable() // A, 2-10, J, Q, K
      table.integer('value').notNullable() // Valor calculado según las reglas
      table.integer('order_received').notNullable() // Orden en que recibió la carta
      
      // Timestamp con valor por defecto para MySQL
      table.timestamp('created_at').defaultTo(this.raw('CURRENT_TIMESTAMP'))
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}