import { integer, sqliteTable, text, index } from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable('arena_rooms',{
  id:text('id').primaryKey(),hostHash:text('host_hash').notNull().unique(),guestHash:text('guest_hash'),
  state:text('state').notNull(),revision:integer('revision').notNull().default(0),expiresAt:integer('expires_at').notNull(),
  seenW:integer('seen_w').notNull().default(0),seenB:integer('seen_b').notNull().default(0)
},table=>[index('arena_rooms_expiry').on(table.expiresAt)]);
export const limits=sqliteTable('arena_limits',{
  key:text('key').primaryKey(),count:integer('n').notNull(),expiresAt:integer('expires_at').notNull()
},table=>[index('arena_limits_expiry').on(table.expiresAt)]);
