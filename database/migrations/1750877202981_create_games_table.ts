import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'games'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('code', 6).notNullable().unique()
      table
        .integer('host_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      
      table.enum('status', ['waiting', 'in_progress', 'finished']).defaultTo('waiting')
      table.integer('max_players').defaultTo(4)
      table.integer('current_turn_player_id').nullable().unsigned()
      
      // Campos para el mazo y cartas usadas
      table.json('deck').nullable()
      table.json('used_cards').nullable()
      
      // Timestamps
      table.timestamp('created_at').defaultTo(this.raw('CURRENT_TIMESTAMP'))
      table.timestamp('updated_at').nullable().defaultTo(this.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'))
      table.timestamp('started_at').nullable()
      table.timestamp('finished_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}