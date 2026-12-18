import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const moduleEnum = z.enum(["babyfood", "price", "fridge", "clothes", "recipe"]);

const recordOut = z.object({
  id: z.number(),
  module: moduleEnum,
  title: z.string(),
  data: z.record(z.string(), z.unknown()),
  isExample: z.boolean(),
  updatedAt: z.string(),
});

const profileOut = z.object({
  homeName: z.string(),
  babyMonths: z.number().nullable(),
  note: z.string(),
  onboarded: z.boolean(),
});

function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type ExampleRow = {
  module: z.infer<typeof moduleEnum>;
  title: string;
  data: Record<string, unknown>;
};

function exampleRows(): ExampleRow[] {
  return [
    // 辅食冷冻库存
    { module: "babyfood", title: "胡萝卜泥", data: { category: "蔬菜", portions: 6, unit: "盒", frozenDate: dateOffset(-5), expiryDate: dateOffset(25), nutrition: "β-胡萝卜素", note: "每盒约30g" } },
    { module: "babyfood", title: "鸡胸肉泥", data: { category: "蛋白质", portions: 4, unit: "盒", frozenDate: dateOffset(-3), expiryDate: dateOffset(27), nutrition: "优质蛋白、铁", note: "解冻后加热透" } },
    { module: "babyfood", title: "南瓜小米粥", data: { category: "主食", portions: 2, unit: "盒", frozenDate: dateOffset(-9), expiryDate: dateOffset(6), nutrition: "碳水、膳食纤维", note: "快吃完了，记得补做" } },
    { module: "babyfood", title: "西兰花泥", data: { category: "蔬菜", portions: 5, unit: "盒", frozenDate: dateOffset(-2), expiryDate: dateOffset(28), nutrition: "维生素C、钙", note: "" } },
    { module: "babyfood", title: "鳕鱼泥", data: { category: "蛋白质", portions: 1, unit: "盒", frozenDate: dateOffset(-12), expiryDate: dateOffset(3), nutrition: "DHA、蛋白", note: "优先吃这一盒" } },
    { module: "babyfood", title: "苹果泥", data: { category: "水果", portions: 3, unit: "盒", frozenDate: dateOffset(-4), expiryDate: dateOffset(20), nutrition: "果胶、维生素", note: "当加餐" } },
    // 商品价格
    { module: "price", title: "纸尿裤 L码", data: { brand: "示例品牌", spec: "54片/包", store: "京东", price: 89, qty: 54, unit: "片", date: dateOffset(-6), note: "活动价" } },
    { module: "price", title: "纸尿裤 L码", data: { brand: "示例品牌", spec: "54片/包", store: "天猫超市", price: 99, qty: 54, unit: "片", date: dateOffset(-20), note: "" } },
    { module: "price", title: "纸尿裤 L码", data: { brand: "示例品牌", spec: "54片/包", store: "拼多多", price: 82.5, qty: 54, unit: "片", date: dateOffset(-2), note: "百亿补贴" } },
    { module: "price", title: "洗衣液", data: { brand: "示例品牌", spec: "3kg", store: "盒马", price: 39.9, qty: 3, unit: "kg", date: dateOffset(-10), note: "" } },
    { module: "price", title: "洗衣液", data: { brand: "示例品牌", spec: "3kg", store: "京东", price: 45.9, qty: 3, unit: "kg", date: dateOffset(-30), note: "" } },
    { module: "price", title: "鸡蛋", data: { brand: "", spec: "30枚", store: "菜市场", price: 21, qty: 30, unit: "枚", date: dateOffset(-1), note: "" } },
    // 冰箱食材
    { module: "fridge", title: "菠菜", data: { location: "冷藏保鲜抽屉", qty: "1把", expiryDate: dateOffset(1), dish: "蒜蓉菠菜", note: "先做这个" } },
    { module: "fridge", title: "鸡腿肉", data: { location: "冷冻室上层", qty: "500g", expiryDate: dateOffset(20), dish: "照烧鸡腿", note: "" } },
    { module: "fridge", title: "豆腐", data: { location: "冷藏室中层", qty: "1盒", expiryDate: dateOffset(2), dish: "麻婆豆腐", note: "" } },
    { module: "fridge", title: "牛奶", data: { location: "冷藏门架", qty: "1L", expiryDate: dateOffset(4), dish: "牛奶燕麦粥", note: "开封3天内喝完" } },
    { module: "fridge", title: "胡萝卜", data: { location: "冷藏保鲜抽屉", qty: "3根", expiryDate: dateOffset(9), dish: "胡萝卜炒肉", note: "" } },
    // 衣服
    { module: "clothes", title: "白色基础T恤", data: { brand: "优衣库", color: "白色", size: "L", season: "夏季", status: "在穿", owner: "我", note: "" } },
    { module: "clothes", title: "黑色羽绒服", data: { brand: "示例品牌", color: "黑色", size: "XL", season: "冬季", status: "收纳中", owner: "我", note: "衣柜顶层收纳箱" } },
    { module: "clothes", title: "蓝色牛仔裤", data: { brand: "示例品牌", color: "蓝色", size: "32", season: "春秋", status: "待洗", owner: "我", note: "" } },
    { module: "clothes", title: "粉色连体衣", data: { brand: "示例品牌", color: "粉色", size: "80码", season: "春秋", status: "在穿", owner: "宝宝", note: "" } },
    { module: "clothes", title: "灰色卫衣", data: { brand: "示例品牌", color: "灰色", size: "M", season: "春秋", status: "待处理", owner: "家人", note: "袖口起球，考虑处理" } },
    // 食谱
    {
      module: "recipe", title: "番茄鸡蛋面",
      data: {
        minutes: 15, tags: "快手 家常", baseServings: 1,
        ingredients: [
          { name: "番茄", amount: 1, unit: "个" },
          { name: "鸡蛋", amount: 1, unit: "个" },
          { name: "挂面", amount: 80, unit: "g" },
          { name: "葱花", amount: 5, unit: "g" },
        ],
        steps: "1. 番茄切块，鸡蛋打散。\n2. 热油炒蛋盛出，再炒番茄出汁。\n3. 加水烧开下面条，煮熟后倒回鸡蛋，撒葱花。",
        note: "",
      },
    },
    {
      module: "recipe", title: "蒜蓉菠菜",
      data: {
        minutes: 8, tags: "素菜 快手", baseServings: 2,
        ingredients: [
          { name: "菠菜", amount: 300, unit: "g" },
          { name: "大蒜", amount: 4, unit: "瓣" },
          { name: "生抽", amount: 1, unit: "勺" },
        ],
        steps: "1. 菠菜焯水30秒捞出。\n2. 热油爆香蒜末，下菠菜大火快炒。\n3. 加生抽和盐调味出锅。",
        note: "",
      },
    },
    {
      module: "recipe", title: "南瓜小米粥（辅食）",
      data: {
        minutes: 30, tags: "辅食 粥", baseServings: 1,
        ingredients: [
          { name: "南瓜", amount: 50, unit: "g" },
          { name: "小米", amount: 30, unit: "g" },
          { name: "清水", amount: 400, unit: "ml" },
        ],
        steps: "1. 小米洗净浸泡15分钟。\n2. 南瓜去皮切小块。\n3. 一起下锅小火煮30分钟至软烂，搅匀。",
        note: "可分装冷冻",
      },
    },
    {
      module: "recipe", title: "照烧鸡腿",
      data: {
        minutes: 25, tags: "下饭 肉菜", baseServings: 2,
        ingredients: [
          { name: "鸡腿肉", amount: 400, unit: "g" },
          { name: "生抽", amount: 2, unit: "勺" },
          { name: "蜂蜜", amount: 1, unit: "勺" },
          { name: "料酒", amount: 1, unit: "勺" },
        ],
        steps: "1. 鸡腿去骨，用生抽、料酒腌15分钟。\n2. 皮朝下煎至金黄，翻面煎熟。\n3. 加蜂蜜和少许水收汁，切块装盘。",
        note: "",
      },
    },
  ];
}

async function seedExamples(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = exampleRows();
  for (const row of rows) {
    await db.insert(schema.records).values({
      module: row.module,
      title: row.title,
      data: JSON.stringify(row.data),
      isExample: 1,
    });
  }
  return rows.length;
}

async function ensureSeeded(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
  if (existing.length === 0) {
    await db.insert(schema.profile).values({ id: 1, homeName: "", babyMonths: null, note: "", onboarded: 0 });
    await seedExamples(ctx);
  }
}

const okResponse = z.object({ ok: z.literal(true), count: z.number() });

export const Actions = {
  getState: defineAction({
    description: "读取家庭资料与全部库存记录（辅食、比价、冰箱、衣服、食谱），首次打开时载入可清空的示例。",
    request: z.object({}),
    response: z.object({ profile: profileOut, records: z.array(recordOut) }),
    async handler(ctx) {
      await ensureSeeded(ctx);
      const db = ctx.db<typeof schema>();
      const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const rows = await db.select().from(schema.records).orderBy(asc(schema.records.id));
      return {
        profile: {
          homeName: prof?.homeName ?? "",
          babyMonths: prof?.babyMonths ?? null,
          note: prof?.note ?? "",
          onboarded: (prof?.onboarded ?? 0) === 1,
        },
        records: rows.map((r) => {
          let data: Record<string, unknown> = {};
          try {
            const parsed: unknown = JSON.parse(r.data);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              data = parsed as Record<string, unknown>;
            }
          } catch {
            data = {};
          }
          return {
            id: r.id,
            module: r.module,
            title: r.title,
            data,
            isExample: r.isExample === 1,
            updatedAt: r.updatedAt.toISOString(),
          };
        }),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存首次自填的家庭资料（称呼、宝宝月龄、备注）。",
    request: z.object({
      homeName: z.string().trim().max(30),
      babyMonths: z.number().int().min(0).max(240).nullable(),
      note: z.string().trim().max(200),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSeeded(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.profile)
        .set({ homeName: args.homeName, babyMonths: args.babyMonths, note: args.note, onboarded: 1 })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true, count: 1 };
    },
  }),

  upsertRecord: defineAction({
    description: "新增或修改一条库存记录（按模块区分：辅食/比价/冰箱/衣服/食谱）。",
    request: z.object({
      id: z.number().int().positive().nullable(),
      module: moduleEnum,
      title: z.string().trim().min(1, "名称不能为空").max(60),
      data: z.record(z.string(), z.unknown()),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; id: number }> {
      await ensureSeeded(ctx);
      const db = ctx.db<typeof schema>();
      if (args.id) {
        await db
          .update(schema.records)
          .set({ title: args.title, data: JSON.stringify(args.data), isExample: 0, updatedAt: new Date() })
          .where(eq(schema.records.id, args.id));
        ctx.invalidateQueries();
        return { ok: true, id: args.id };
      }
      const [inserted] = await db
        .insert(schema.records)
        .values({ module: args.module, title: args.title, data: JSON.stringify(args.data), isExample: 0 })
        .returning();
      ctx.invalidateQueries();
      return { ok: true, id: inserted?.id ?? 0 };
    },
  }),

  deleteRecord: defineAction({
    description: "删除一条库存记录。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.records).where(eq(schema.records.id, args.id));
      ctx.invalidateQueries();
      return { ok: true, count: 1 };
    },
  }),

  clearExamples: defineAction({
    description: "一键清空全部示例记录，保留用户自己录入的数据。",
    request: z.object({}),
    response: okResponse,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const before = await db.select().from(schema.records).where(eq(schema.records.isExample, 1));
      await db.delete(schema.records).where(eq(schema.records.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true, count: before.length };
    },
  }),

  clearAll: defineAction({
    description: "清空全部库存记录（示例和自录都删），家庭资料保留。",
    request: z.object({}),
    response: okResponse,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const before = await db.select().from(schema.records);
      await db.delete(schema.records);
      ctx.invalidateQueries();
      return { ok: true, count: before.length };
    },
  }),

  restoreExamples: defineAction({
    description: "重新载入示例记录（已有示例时不重复添加）。",
    request: z.object({}),
    response: okResponse,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      await ensureSeeded(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.records).where(eq(schema.records.isExample, 1));
      if (existing.length > 0) return { ok: true, count: 0 };
      const count = await seedExamples(ctx);
      ctx.invalidateQueries();
      return { ok: true, count };
    },
  }),
} satisfies ActionsModule;
