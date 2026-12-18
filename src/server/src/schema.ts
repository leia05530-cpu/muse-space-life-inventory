import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  module: text("module", {
    enum: ["babyfood", "price", "fridge", "clothes", "recipe"],
  }).notNull(),
  title: text("title").notNull(),
  data: text("data").notNull(),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  homeName: text("home_name").notNull().default(""),
  babyMonths: integer("baby_months"),
  note: text("note").notNull().default(""),
  onboarded: integer("onboarded").notNull().default(0),
});
