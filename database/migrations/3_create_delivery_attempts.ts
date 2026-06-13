import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'delivery_attempts'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.db.rawQuery('gen_random_uuid()').knexQuery)
      table.uuid('delivery_id').notNullable().references('id').inTable('webhook_deliveries').onDelete('CASCADE')
      table.integer('attempt_number').notNullable()
      table.integer('http_status').nullable()
      table.text('error').nullable()
      table.timestamp('attempted_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
