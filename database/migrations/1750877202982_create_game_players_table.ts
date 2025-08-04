import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'game_players'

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
        .integer('user_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      
      table.json('cards').nullable() // Cartas del jugador
      table.integer('total_points').defaultTo(0)
      table.boolean('has_finished_turn').defaultTo(false)
      table.boolean('has_abandoned').defaultTo(false)
      table.integer('turn_order').nullable()
      table.enum('status', ['active', 'finished', 'abandoned']).defaultTo('active')
      
      // Timestamps con valores por defecto explícitos para MySQL
      table.timestamp('joined_at').defaultTo(this.raw('CURRENT_TIMESTAMP'))
      table.timestamp('created_at').defaultTo(this.raw('CURRENT_TIMESTAMP'))
      table.timestamp('updated_at').nullable().defaultTo(this.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
      
      // Un usuario solo puede estar una vez por partida
      table.unique(['game_id', 'user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}