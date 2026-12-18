import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
Baby,
BookOpen,
ChefHat,
Eraser,
Home,
Minus,
Pencil,
Plus,
Refrigerator,
RotateCcw,
Search,
Settings2,
Shirt,
ShoppingBasket,
Trash2,
TriangleAlert,
X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Rec = State["records"][number];
type ModuleKey = Rec["module"];
type Tab = "home" | ModuleKey;

const MODULES: { key: ModuleKey; label: string; desc: string; color: string; icon: ReactNode }[] = [
  { key: "babyfood", label: "辅食冷冻库存", desc: "营养搭配 · 盒数管理", color: "#e75480", icon: <Baby size={26} /> },
  { key: "price", label: "常买商品比价", desc: "价格记录 · 最低价", color: "#f2622e", icon: <ShoppingBasket size={26} /> },
  { key: "fridge", label: "冰箱食材", desc: "摆放位置 · 先做哪道菜", color: "#0e7a5f", icon: <Refrigerator size={26} /> },
  { key: "clothes", label: "衣服管理", desc: "品牌颜色 · 状态筛选", color: "#7c5cd6", icon: <Shirt size={26} /> },
  { key: "recipe", label: "食谱本", desc: "按食材搜 · 份数缩放", color: "#d99a06", icon: <BookOpen size={26} /> },
];

const s = (d: Record<string, unknown>, k: string): string =>
  typeof d[k] === "string" ? (d[k] as string) : "";
const num = (d: Record<string, unknown>, k: string, def = 0): number =>
  typeof d[k] === "number" && Number.isFinite(d[k] as number) ? (d[k] as number) : def;

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const t = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(t.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - today.getTime()) / 86400000);
}

function expiryLabel(dateStr: string): { text: string; tone: "red" | "orange" | "green" | "dim" } {
  const d = daysUntil(dateStr);
  if (d === null) return { text: "未填到期日", tone: "dim" };
  if (d < 0) return { text: `已过期 ${-d} 天`, tone: "red" };
  if (d === 0) return { text: "今天到期", tone: "red" };
  if (d <= 3) return { text: `还剩 ${d} 天`, tone: "orange" };
  return { text: `还剩 ${d} 天`, tone: "green" };
}

const toneClass: Record<string, string> = {
  red: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  orange: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  dim: "bg-[var(--surface-alt)] text-[var(--dim)]",
};

function fmtAmount(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

type ConfirmState = { title: string; body: string; actionLabel: string; run: () => void } | null;
type FormState = { module: ModuleKey; record: Rec | null } | null;

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<Tab>("home");
  const [form, setForm] = useState<FormState>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [notice, setNotice] = useState("");
  const [showProfile, setShowProfile] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 2600);
  };

  const upsert = useMutation({
    mutationFn: (args: { id: number | null; module: ModuleKey; title: string; data: Record<string, unknown> }) =>
      api.upsertRecord(args),
    onSuccess: () => {
      invalidate();
      setForm(null);
      flash("已保存");
    },
    onError: (e) => flash(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteRecord({ id }),
    onSuccess: () => {
      invalidate();
      flash("已删除");
    },
    onError: () => flash("删除失败，请重试"),
  });
  const clearExamples = useMutation({
    mutationFn: () => api.clearExamples({}),
    onSuccess: (r) => {
      invalidate();
      flash(r.count > 0 ? `已清空 ${r.count} 条示例` : "没有示例可清空");
    },
    onError: () => flash("操作失败，请重试"),
  });
  const clearAll = useMutation({
    mutationFn: () => api.clearAll({}),
    onSuccess: (r) => {
      invalidate();
      flash(`已清空全部 ${r.count} 条记录`);
    },
    onError: () => flash("操作失败，请重试"),
  });
  const restoreExamples = useMutation({
    mutationFn: () => api.restoreExamples({}),
    onSuccess: (r) => {
      invalidate();
      flash(r.count > 0 ? `已载入 ${r.count} 条示例` : "示例已在列表中");
    },
    onError: () => flash("操作失败，请重试"),
  });
  const saveProfile = useMutation({
    mutationFn: (args: { homeName: string; babyMonths: number | null; note: string }) =>
      api.saveProfile(args),
    onSuccess: () => {
      invalidate();
      setShowProfile(false);
      flash("家庭资料已保存");
    },
    onError: () => flash("保存失败，请重试"),
  });

  const data = state.data;
  const records = useMemo(() => data?.records ?? [], [data]);
  const byModule = useMemo(() => {
    const map: Record<ModuleKey, Rec[]> = { babyfood: [], price: [], fridge: [], clothes: [], recipe: [] };
    for (const r of records) map[r.module].push(r);
    return map;
  }, [records]);
  const exampleCount = records.filter((r) => r.isExample).length;

  const askDelete = (rec: Rec) =>
    setConfirm({
      title: `删除「${rec.title}」？`,
      body: "删除后无法恢复。",
      actionLabel: "删除",
      run: () => remove.mutate(rec.id),
    });

  if (state.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center text-[var(--dim)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        正在打开你的库存本…
      </div>
    );
  }
  if (state.error || !data) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-16 text-center">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <p className="text-[var(--text)]">加载失败，请重试。</p>
        <button
          type="button"
          onClick={() => state.refetch()}
          className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]"
        >
          重新加载
        </button>
      </div>
    );
  }

  const profile = data.profile;
  const expiring = [...byModule.fridge, ...byModule.babyfood]
    .map((r) => ({ rec: r, days: daysUntil(s(r.data, "expiryDate")) }))
    .filter((x): x is { rec: Rec; days: number } => x.days !== null && x.days <= 3)
    .sort((a, b) => a.days - b.days);
  const lowStock = byModule.babyfood.filter((r) => num(r.data, "portions") <= 2);
  const cookFirst = [...byModule.fridge]
    .sort((a, b) => (daysUntil(s(a.data, "expiryDate")) ?? 999) - (daysUntil(s(b.data, "expiryDate")) ?? 999))
    .slice(0, 3);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        {tab === "home" && (
          <>
            <header className="pt-2">
              <p className="text-sm text-[var(--dim)]">
                {profile.homeName ? `${profile.homeName}的库存本` : "生活库存合集"}
                {profile.babyMonths !== null ? ` · 宝宝 ${profile.babyMonths} 个月` : ""}
              </p>
              <h1 className="mt-1 text-3xl font-extrabold leading-tight">
                今天先处理什么？
              </h1>
            </header>

            {!profile.onboarded && (
              <ProfileForm
                initial={profile}
                saving={saveProfile.isPending}
                onSave={(v) => saveProfile.mutate(v)}
                onSkip={() => saveProfile.mutate({ homeName: "", babyMonths: null, note: "" })}
              />
            )}

            <section aria-label="今日提醒" className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--red)]">
                  <TriangleAlert size={16} /> 临期食材
                </div>
                <p className="mt-1 text-3xl font-extrabold">{expiring.length}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  {expiring.length > 0
                    ? expiring.slice(0, 3).map((x) => x.rec.title).join("、") + " 3天内到期"
                    : "3天内没有到期的食材"}
                </p>
              </div>
              <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <div className="flex items-center gap-1.5 text-sm font-medium text-[#e75480]">
                  <Baby size={16} /> 辅食低库存
                </div>
                <p className="mt-1 text-3xl font-extrabold">{lowStock.length}</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  {lowStock.length > 0
                    ? lowStock.slice(0, 3).map((r) => r.title).join("、") + " 只剩2盒以内"
                    : "辅食库存充足"}
                </p>
              </div>
            </section>

            {cookFirst.length > 0 && (
              <section aria-label="先做这些菜" className="mt-4 rounded-3xl bg-[var(--accent)] p-4 text-[var(--on-accent)] shadow-sm">
                <h2 className="flex items-center gap-2 font-bold">
                  <ChefHat size={19} /> 先做这些菜
                </h2>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {cookFirst.map((r) => {
                    const exp = expiryLabel(s(r.data, "expiryDate"));
                    return (
                      <li key={r.id} className="flex items-baseline justify-between gap-3">
                        <span>
                          {r.title}
                          {s(r.data, "dish") ? <span className="opacity-90"> → {s(r.data, "dish")}</span> : null}
                        </span>
                        <span className="shrink-0 text-xs opacity-90">{exp.text}</span>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => setTab("fridge")}
                  className="mt-3 rounded-full bg-white/20 px-4 py-1.5 text-sm font-medium"
                >
                  查看冰箱食材
                </button>
              </section>
            )}

            <section aria-label="五大模块" className="mt-6">
              <h2 className="text-lg font-bold">五大库存</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {MODULES.map((m, i) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setTab(m.key)}
                    className={`rounded-3xl bg-[var(--surface)] p-4 text-left shadow-sm active:scale-[0.98] ${i === 4 ? "col-span-2" : ""}`}
                  >
                    <span
                      className="inline-flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                      style={{ backgroundColor: m.color }}
                    >
                      {m.icon}
                    </span>
                    <span className="mt-2 block font-bold">{m.label}</span>
                    <span className="mt-0.5 block text-xs text-[var(--dim)]">{m.desc}</span>
                    <span className="mt-2 block text-sm font-semibold" style={{ color: m.color }}>
                      {byModule[m.key].length} 条记录
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section aria-label="设置" className="mt-8 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
              <h2 className="flex items-center gap-2 font-bold">
                <Settings2 size={18} /> 设置与数据
              </h2>
              {profile.note && <p className="mt-2 text-sm text-[var(--dim)]">备注：{profile.note}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowProfile((v) => !v)}
                  className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
                >
                  编辑家庭资料
                </button>
                {exampleCount > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirm({
                        title: "清空全部示例？",
                        body: `将删除 ${exampleCount} 条示例记录，你自己录入的内容不受影响。`,
                        actionLabel: "清空示例",
                        run: () => clearExamples.mutate(),
                      })
                    }
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
                  >
                    <Eraser size={15} /> 清空示例（{exampleCount}条）
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => restoreExamples.mutate()}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
                  >
                    <RotateCcw size={15} /> 恢复示例
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setConfirm({
                      title: "清空全部记录？",
                      body: "五大模块的记录（包括自己录入的）都会被删除，家庭资料保留。此操作无法恢复。",
                      actionLabel: "全部清空",
                      run: () => clearAll.mutate(),
                    })
                  }
                  className="rounded-full bg-red-50 px-4 py-2 text-sm font-medium text-[var(--red)] dark:bg-red-950"
                >
                  清空全部记录
                </button>
              </div>
              {showProfile && (
                <ProfileForm
                  initial={profile}
                  saving={saveProfile.isPending}
                  onSave={(v) => saveProfile.mutate(v)}
                />
              )}
            </section>
          </>
        )}

        {tab === "babyfood" && (
          <BabyfoodView
            items={byModule.babyfood}
            onAdd={() => setForm({ module: "babyfood", record: null })}
            onEdit={(r) => setForm({ module: "babyfood", record: r })}
            onDelete={askDelete}
            onAdjust={(r, delta) =>
              upsert.mutate({
                id: r.id,
                module: "babyfood",
                title: r.title,
                data: { ...r.data, portions: Math.max(0, num(r.data, "portions") + delta) },
              })
            }
          />
        )}
        {tab === "price" && (
          <PriceView
            items={byModule.price}
            onAdd={() => setForm({ module: "price", record: null })}
            onEdit={(r) => setForm({ module: "price", record: r })}
            onDelete={askDelete}
          />
        )}
        {tab === "fridge" && (
          <FridgeView
            items={byModule.fridge}
            onAdd={() => setForm({ module: "fridge", record: null })}
            onEdit={(r) => setForm({ module: "fridge", record: r })}
            onDelete={askDelete}
            onUsed={(r) => remove.mutate(r.id)}
          />
        )}
        {tab === "clothes" && (
          <ClothesView
            items={byModule.clothes}
            onAdd={() => setForm({ module: "clothes", record: null })}
            onEdit={(r) => setForm({ module: "clothes", record: r })}
            onDelete={askDelete}
            onStatus={(r, status) =>
              upsert.mutate({ id: r.id, module: "clothes", title: r.title, data: { ...r.data, status } })
            }
          />
        )}
        {tab === "recipe" && (
          <RecipeView
            items={byModule.recipe}
            fridgeTitles={byModule.fridge.map((r) => r.title)}
            onAdd={() => setForm({ module: "recipe", record: null })}
            onEdit={(r) => setForm({ module: "recipe", record: r })}
            onDelete={askDelete}
          />
        )}
      </main>

      <nav
        aria-label="模块导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-6">
          <TabButton active={tab === "home"} label="首页" icon={<Home size={21} />} onClick={() => setTab("home")} />
          {MODULES.map((m) => (
            <TabButton
              key={m.key}
              active={tab === m.key}
              label={m.label.replace("冷冻库存", "").replace("常买商品", "").replace("食材", "").replace("管理", "")}
              icon={m.icon}
              onClick={() => setTab(m.key)}
            />
          ))}
        </div>
      </nav>

      {form && (
        <RecordForm
          key={`${form.module}-${form.record?.id ?? "new"}`}
          module={form.module}
          record={form.record}
          saving={upsert.isPending}
          onClose={() => setForm(null)}
          onSave={(title, data) =>
            upsert.mutate({ id: form.record?.id ?? null, module: form.module, title, data })
          }
        />
      )}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={confirm.title}>
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 shadow-xl">
            <h2 className="text-lg font-bold">{confirm.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{confirm.body}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="rounded-full bg-[var(--surface-alt)] py-2.5 font-medium"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  confirm.run();
                  setConfirm(null);
                }}
                className="rounded-full bg-[var(--red)] py-2.5 font-medium text-white"
              >
                {confirm.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-24 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-[var(--text)] px-4 py-2 text-sm font-medium text-[var(--bg)] shadow-lg"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

function TabButton({ active, label, icon, onClick }: { active: boolean; label: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
        active ? "text-[var(--accent)]" : "text-[var(--dim)]"
      }`}
    >
      <span className="[&_svg]:h-[21px] [&_svg]:w-[21px]">{icon}</span>
      {label}
    </button>
  );
}

function ProfileForm({
  initial,
  saving,
  onSave,
  onSkip,
}: {
  initial: State["profile"];
  saving: boolean;
  onSave: (v: { homeName: string; babyMonths: number | null; note: string }) => void;
  onSkip?: () => void;
}) {
  const [homeName, setHomeName] = useState(initial.homeName);
  const [babyMonths, setBabyMonths] = useState(initial.babyMonths?.toString() ?? "");
  const [note, setNote] = useState(initial.note);
  return (
    <section aria-label="填写家庭资料" className="mt-5 rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] p-4">
      <h2 className="font-bold">先填一下你家的情况</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">都是选填，填完库存本就是你家的了。下方带「示例」标记的内容可以一键清空。</p>
      <div className="mt-3 space-y-3">
        <label className="block text-sm font-medium">
          家庭称呼
          <input
            aria-label="家庭称呼"
            value={homeName}
            onChange={(e) => setHomeName(e.target.value)}
            {...FIELDS.saveProfile.homeName}
            placeholder="如：小明家"
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </label>
        <label className="block text-sm font-medium">
          宝宝月龄（没有可留空）
          <input
            aria-label="宝宝月龄"
            type="number"
            inputMode="numeric"
            min={0}
            max={240}
            value={babyMonths}
            onChange={(e) => setBabyMonths(e.target.value)}
            placeholder="如：8"
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </label>
        <label className="block text-sm font-medium">
          备注
          <input
            aria-label="家庭备注"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            {...FIELDS.saveProfile.note}
            placeholder="如：每周日集中做辅食"
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
          />
        </label>
      </div>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            onSave({
              homeName: homeName.trim(),
              babyMonths: babyMonths.trim() === "" ? null : Math.max(0, Math.floor(Number(babyMonths) || 0)),
              note: note.trim(),
            })
          }
          className="flex-1 rounded-full bg-[var(--accent)] py-2.5 font-bold text-[var(--on-accent)] disabled:opacity-50"
        >
          保存
        </button>
        {onSkip && (
          <button type="button" onClick={onSkip} className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 font-medium">
            先跳过
          </button>
        )}
      </div>
    </section>
  );
}

function ViewHeader({ title, count, color, onAdd }: { title: string; count: number; color: string; onAdd: () => void }) {
  return (
    <header className="flex items-center justify-between gap-3 pt-2">
      <div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="mt-0.5 text-sm text-[var(--dim)]">共 {count} 条</p>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="flex shrink-0 items-center gap-1 rounded-full px-4 py-2.5 font-bold text-white shadow-sm active:scale-95"
        style={{ backgroundColor: color }}
      >
        <Plus size={18} /> 新增
      </button>
    </header>
  );
}

function ExampleBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[11px] font-medium text-[var(--dim)]">
      示例
    </span>
  );
}

function CardActions({ title, onEdit, onDelete }: { title: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex shrink-0 gap-1">
      <button
        type="button"
        aria-label={`编辑${title}`}
        onClick={onEdit}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
      >
        <Pencil size={16} />
      </button>
      <button
        type="button"
        aria-label={`删除${title}`}
        onClick={onDelete}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--red)]"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}

function EmptyState({ text, onAdd }: { text: string; onAdd: () => void }) {
  return (
    <div className="mt-6 rounded-3xl bg-[var(--surface)] p-8 text-center shadow-sm">
      <p className="text-[var(--dim)]">{text}</p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--on-accent)]"
      >
        添加第一条
      </button>
    </div>
  );
}

function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  return (
    <label className="mt-4 flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1">
      <Search size={17} className="shrink-0 text-[var(--dim)]" />
      <input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent py-2 outline-none"
      />
      {value && (
        <button type="button" aria-label="清除搜索" onClick={() => onChange("")} className="shrink-0 text-[var(--dim)]">
          <X size={16} />
        </button>
      )}
    </label>
  );
}

/* ---------- 辅食冷冻库存 ---------- */

const BABY_CATEGORIES = ["蛋白质", "蔬菜", "主食", "水果", "其他"];
const CATEGORY_COLORS: Record<string, string> = {
  蛋白质: "#e75480",
  蔬菜: "#2e9e5b",
  主食: "#f5b921",
  水果: "#f2622e",
  其他: "#8a9a91",
};

function BabyfoodView({
  items,
  onAdd,
  onEdit,
  onDelete,
  onAdjust,
}: {
  items: Rec[];
  onAdd: () => void;
  onEdit: (r: Rec) => void;
  onDelete: (r: Rec) => void;
  onAdjust: (r: Rec, delta: number) => void;
}) {
  const [query, setQuery] = useState("");
  const sorted = [...items].sort(
    (a, b) => (daysUntil(s(a.data, "expiryDate")) ?? 999) - (daysUntil(s(b.data, "expiryDate")) ?? 999),
  );
  const filtered = sorted.filter(
    (r) => !query || r.title.includes(query) || s(r.data, "category").includes(query) || s(r.data, "nutrition").includes(query),
  );
  const totals = BABY_CATEGORIES.map((cat) => ({
    cat,
    portions: items.filter((r) => s(r.data, "category") === cat).reduce((sum, r) => sum + num(r.data, "portions"), 0),
  }));
  const totalPortions = totals.reduce((sum, t) => sum + t.portions, 0);
  const missing = totals.filter((t) => t.cat !== "其他" && t.portions === 0).map((t) => t.cat);
  const lowCats = totals.filter((t) => t.cat !== "其他" && t.portions > 0 && t.portions <= 2).map((t) => t.cat);

  return (
    <>
      <ViewHeader title="辅食冷冻库存" count={items.length} color="#e75480" onAdd={onAdd} />
      {items.length > 0 && (
        <section aria-label="营养平衡" className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
          <h2 className="font-bold">营养平衡 · 共 {totalPortions} 盒</h2>
          <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-[var(--surface-alt)]" role="img" aria-label={totals.map((t) => `${t.cat}${t.portions}盒`).join("，")}>
            {totals
              .filter((t) => t.portions > 0)
              .map((t) => (
                <div
                  key={t.cat}
                  style={{ width: `${totalPortions ? (t.portions / totalPortions) * 100 : 0}%`, backgroundColor: CATEGORY_COLORS[t.cat] }}
                />
              ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {totals.map((t) => (
              <li key={t.cat} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[t.cat] }} />
                {t.cat} {t.portions}盒
              </li>
            ))}
          </ul>
          {(missing.length > 0 || lowCats.length > 0) && (
            <p className="mt-2 text-sm text-[var(--orange)]">
              {missing.length > 0 && `还缺${missing.join("、")}类辅食。`}
              {lowCats.length > 0 && `${lowCats.join("、")}只剩2盒以内，建议补做。`}
            </p>
          )}
        </section>
      )}
      <SearchBox value={query} onChange={setQuery} label="搜索辅食" placeholder="搜辅食名、类别或营养" />
      {items.length === 0 ? (
        <EmptyState text="还没有辅食库存，做好的辅食分装冷冻后记在这里。" onAdd={onAdd} />
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-center text-[var(--dim)]">没有符合「{query}」的辅食。</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((r) => {
            const exp = expiryLabel(s(r.data, "expiryDate"));
            const portions = num(r.data, "portions");
            return (
              <li key={r.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 font-bold">
                      {r.title}
                      <ExampleBadge show={r.isExample} />
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className="rounded-full px-2 py-0.5 font-medium text-white"
                        style={{ backgroundColor: CATEGORY_COLORS[s(r.data, "category")] ?? "#8a9a91" }}
                      >
                        {s(r.data, "category") || "其他"}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${toneClass[exp.tone]}`}>{exp.text}</span>
                      {portions <= 2 && (
                        <span className="rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                          低库存
                        </span>
                      )}
                    </p>
                    <p className="mt-1.5 text-sm text-[var(--dim)]">
                      {s(r.data, "nutrition") && <>营养：{s(r.data, "nutrition")} · </>}
                      {s(r.data, "frozenDate") && <>冷冻于 {s(r.data, "frozenDate")}</>}
                      {s(r.data, "note") && <> · {s(r.data, "note")}</>}
                    </p>
                  </div>
                  <CardActions title={r.title} onEdit={() => onEdit(r)} onDelete={() => onDelete(r)} />
                </div>
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--surface-alt)] px-3 py-2">
                  <span className="text-sm text-[var(--dim)]">剩余库存</span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`${r.title}吃掉一盒`}
                      disabled={portions <= 0}
                      onClick={() => onAdjust(r, -1)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] font-bold shadow-sm disabled:opacity-40"
                    >
                      <Minus size={17} />
                    </button>
                    <span className="min-w-14 text-center text-lg font-extrabold">
                      {portions} {s(r.data, "unit") || "盒"}
                    </span>
                    <button
                      type="button"
                      aria-label={`${r.title}增加一盒`}
                      onClick={() => onAdjust(r, 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] font-bold shadow-sm"
                    >
                      <Plus size={17} />
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ---------- 常买商品比价 ---------- */

function PriceView({
  items,
  onAdd,
  onEdit,
  onDelete,
}: {
  items: Rec[];
  onAdd: () => void;
  onEdit: (r: Rec) => void;
  onDelete: (r: Rec) => void;
}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const map = new Map<string, Rec[]>();
    for (const r of items) {
      const list = map.get(r.title) ?? [];
      list.push(r);
      map.set(r.title, list);
    }
    return [...map.entries()]
      .map(([title, list]) => ({
        title,
        list: [...list].sort((a, b) => num(a.data, "price") - num(b.data, "price")),
      }))
      .filter(
        (g) =>
          !query ||
          g.title.includes(query) ||
          g.list.some((r) => s(r.data, "store").includes(query) || s(r.data, "brand").includes(query)),
      )
      .sort((a, b) => a.title.localeCompare(b.title, "zh"));
  }, [items, query]);

  return (
    <>
      <ViewHeader title="常买商品比价" count={items.length} color="#f2622e" onAdd={onAdd} />
      <p className="mt-2 text-sm text-[var(--dim)]">每次买完记一笔价格，下次照着最低价那家买。</p>
      <SearchBox value={query} onChange={setQuery} label="搜索商品" placeholder="搜商品、品牌或店铺" />
      {items.length === 0 ? (
        <EmptyState text="还没有价格记录，买完东西顺手记一笔。" onAdd={onAdd} />
      ) : groups.length === 0 ? (
        <p className="mt-6 text-center text-[var(--dim)]">没有符合「{query}」的商品。</p>
      ) : (
        <div className="mt-4 space-y-4">
          {groups.map((g) => {
            const lowest = g.list[0];
            const lowestPrice = lowest ? num(lowest.data, "price") : 0;
            return (
              <section key={g.title} aria-label={g.title} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <h3 className="flex flex-wrap items-baseline justify-between gap-2 font-bold">
                  {g.title}
                  {lowest && (
                    <span className="text-sm font-semibold text-[var(--orange)]">
                      最低 ¥{lowestPrice.toFixed(2)} · {s(lowest.data, "store") || "未填店铺"}
                    </span>
                  )}
                </h3>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {g.list.map((r, idx) => {
                    const price = num(r.data, "price");
                    const qty = num(r.data, "qty");
                    const diff = lowestPrice > 0 ? ((price - lowestPrice) / lowestPrice) * 100 : 0;
                    return (
                      <li key={r.id} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium">
                            {s(r.data, "store") || "未填店铺"}
                            {idx === 0 && g.list.length > 1 && (
                              <span className="rounded-full bg-[var(--orange)] px-2 py-0.5 text-[11px] font-bold text-white">
                                最低价
                              </span>
                            )}
                            <ExampleBadge show={r.isExample} />
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--dim)]">
                            {[s(r.data, "brand"), s(r.data, "spec"), s(r.data, "date"), s(r.data, "note")]
                              .filter(Boolean)
                              .join(" · ")}
                            {qty > 0 && ` · ¥${(price / qty).toFixed(2)}/${s(r.data, "unit") || "件"}`}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className={`font-extrabold ${idx === 0 && g.list.length > 1 ? "text-[var(--orange)]" : ""}`}>
                            ¥{price.toFixed(2)}
                          </p>
                          {idx > 0 && diff > 0 && <p className="text-xs text-[var(--dim)]">贵 {diff.toFixed(0)}%</p>}
                        </div>
                        <CardActions title={`${g.title} ${s(r.data, "store")}`} onEdit={() => onEdit(r)} onDelete={() => onDelete(r)} />
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- 冰箱食材 ---------- */

function FridgeView({
  items,
  onAdd,
  onEdit,
  onDelete,
  onUsed,
}: {
  items: Rec[];
  onAdd: () => void;
  onEdit: (r: Rec) => void;
  onDelete: (r: Rec) => void;
  onUsed: (r: Rec) => void;
}) {
  const [query, setQuery] = useState("");
  const sorted = [...items].sort(
    (a, b) => (daysUntil(s(a.data, "expiryDate")) ?? 999) - (daysUntil(s(b.data, "expiryDate")) ?? 999),
  );
  const filtered = sorted.filter(
    (r) =>
      !query ||
      r.title.includes(query) ||
      s(r.data, "location").includes(query) ||
      s(r.data, "dish").includes(query),
  );
  const cookFirst = sorted.filter((r) => {
    const d = daysUntil(s(r.data, "expiryDate"));
    return d !== null && d <= 5;
  });
  const locations = [...new Set(filtered.map((r) => s(r.data, "location") || "未填位置"))];

  return (
    <>
      <ViewHeader title="冰箱食材" count={items.length} color="#0e7a5f" onAdd={onAdd} />
      {cookFirst.length > 0 && (
        <section aria-label="先做这些菜" className="mt-4 rounded-3xl bg-[var(--accent)] p-4 text-[var(--on-accent)] shadow-sm">
          <h2 className="flex items-center gap-2 font-bold">
            <ChefHat size={19} /> 先做这些菜（5天内到期）
          </h2>
          <ol className="mt-2 space-y-1.5 text-sm">
            {cookFirst.map((r, i) => (
              <li key={r.id} className="flex items-baseline justify-between gap-3">
                <span>
                  {i + 1}. {r.title}
                  {s(r.data, "dish") ? ` → 做「${s(r.data, "dish")}」` : ""}
                </span>
                <span className="shrink-0 text-xs opacity-90">{expiryLabel(s(r.data, "expiryDate")).text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <SearchBox value={query} onChange={setQuery} label="搜索食材" placeholder="搜食材、位置或想做的菜" />
      {items.length === 0 ? (
        <EmptyState text="冰箱里有什么，记下来就不会放到过期了。" onAdd={onAdd} />
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-center text-[var(--dim)]">没有符合「{query}」的食材。</p>
      ) : (
        locations.map((loc) => (
          <section key={loc} aria-label={loc} className="mt-5">
            <h2 className="flex items-center gap-2 font-bold">
              <Refrigerator size={17} className="text-[var(--accent)]" /> {loc}
            </h2>
            <ul className="mt-2 space-y-3">
              {filtered
                .filter((r) => (s(r.data, "location") || "未填位置") === loc)
                .map((r) => {
                  const exp = expiryLabel(s(r.data, "expiryDate"));
                  return (
                    <li key={r.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="flex flex-wrap items-center gap-2 font-bold">
                            {r.title}
                            {s(r.data, "qty") && <span className="text-sm font-medium text-[var(--dim)]">{s(r.data, "qty")}</span>}
                            <ExampleBadge show={r.isExample} />
                          </h3>
                          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className={`rounded-full px-2 py-0.5 font-medium ${toneClass[exp.tone]}`}>{exp.text}</span>
                            {s(r.data, "expiryDate") && <span className="text-[var(--dim)]">{s(r.data, "expiryDate")} 到期</span>}
                          </p>
                          {(s(r.data, "dish") || s(r.data, "note")) && (
                            <p className="mt-1.5 text-sm text-[var(--dim)]">
                              {s(r.data, "dish") && <>打算做：{s(r.data, "dish")}</>}
                              {s(r.data, "dish") && s(r.data, "note") && " · "}
                              {s(r.data, "note")}
                            </p>
                          )}
                        </div>
                        <CardActions title={r.title} onEdit={() => onEdit(r)} onDelete={() => onDelete(r)} />
                      </div>
                      <button
                        type="button"
                        onClick={() => onUsed(r)}
                        className="mt-3 w-full rounded-full bg-[var(--surface-alt)] py-2 text-sm font-medium text-[var(--accent)]"
                      >
                        已用完，移出冰箱
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

/* ---------- 衣服管理 ---------- */

const CLOTH_STATUSES = ["在穿", "收纳中", "待洗", "待处理"];
const COLOR_HEX: Record<string, string> = {
  白色: "#f5f5f5", 黑色: "#262626", 灰色: "#9aa0a6", 红色: "#d64545", 粉色: "#f2a7c3",
  橙色: "#f2622e", 黄色: "#f5b921", 绿色: "#2e9e5b", 蓝色: "#3b6fd4", 紫色: "#7c5cd6",
  棕色: "#8a5a3b", 米色: "#e8dcc4",
};

function ClothesView({
  items,
  onAdd,
  onEdit,
  onDelete,
  onStatus,
}: {
  items: Rec[];
  onAdd: () => void;
  onEdit: (r: Rec) => void;
  onDelete: (r: Rec) => void;
  onStatus: (r: Rec, status: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
  const [status, setStatus] = useState("");
  const brands = [...new Set(items.map((r) => s(r.data, "brand")).filter(Boolean))];
  const colors = [...new Set(items.map((r) => s(r.data, "color")).filter(Boolean))];
  const filtered = items.filter(
    (r) =>
      (!query || r.title.includes(query) || s(r.data, "owner").includes(query)) &&
      (!brand || s(r.data, "brand") === brand) &&
      (!color || s(r.data, "color") === color) &&
      (!status || s(r.data, "status") === status),
  );

  return (
    <>
      <ViewHeader title="衣服管理" count={items.length} color="#7c5cd6" onAdd={onAdd} />
      <SearchBox value={query} onChange={setQuery} label="搜索衣服" placeholder="搜衣服名或归属人" />
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="按状态筛选">
        {["", ...CLOTH_STATUSES].map((st) => (
          <button
            key={st || "all"}
            type="button"
            onClick={() => setStatus(st)}
            aria-pressed={status === st}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
              status === st ? "bg-[#7c5cd6] text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-sm"
            }`}
          >
            {st || "全部状态"}
            {st && ` ${items.filter((r) => s(r.data, "status") === st).length}`}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-sm font-medium">
          品牌
          <select
            aria-label="按品牌筛选"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
          >
            <option value="">全部品牌</option>
            {brands.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          颜色
          <select
            aria-label="按颜色筛选"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
          >
            <option value="">全部颜色</option>
            {colors.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {items.length === 0 ? (
        <EmptyState text="衣柜里有什么，记下来换季时一目了然。" onAdd={onAdd} />
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-center text-[var(--dim)]">没有符合筛选条件的衣服，换个条件试试。</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((r) => {
            const colorName = s(r.data, "color");
            return (
              <li key={r.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 h-10 w-10 shrink-0 rounded-2xl border border-[var(--border)]"
                      style={{ backgroundColor: COLOR_HEX[colorName] ?? "#d8e2db" }}
                    />
                    <div className="min-w-0">
                      <h3 className="flex flex-wrap items-center gap-2 font-bold">
                        {r.title}
                        <ExampleBadge show={r.isExample} />
                      </h3>
                      <p className="mt-0.5 text-sm text-[var(--dim)]">
                        {[s(r.data, "brand"), colorName, s(r.data, "size"), s(r.data, "season"), s(r.data, "owner")]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {s(r.data, "note") && <p className="mt-0.5 text-sm text-[var(--dim)]">{s(r.data, "note")}</p>}
                    </div>
                  </div>
                  <CardActions title={r.title} onEdit={() => onEdit(r)} onDelete={() => onDelete(r)} />
                </div>
                <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-alt)] px-3 py-1.5 text-sm">
                  <span className="text-[var(--dim)]">当前状态</span>
                  <select
                    aria-label={`${r.title}的状态`}
                    value={s(r.data, "status") || "在穿"}
                    onChange={(e) => onStatus(r, e.target.value)}
                    className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-medium shadow-sm"
                  >
                    {CLOTH_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ---------- 食谱本 ---------- */

type Ingredient = { name: string; amount: number; unit: string };

function ingredientsOf(r: Rec): Ingredient[] {
  const raw = r.data["ingredients"];
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    const name = typeof o["name"] === "string" ? o["name"] : "";
    if (!name) return [];
    return [{
      name,
      amount: typeof o["amount"] === "number" ? o["amount"] : 0,
      unit: typeof o["unit"] === "string" ? o["unit"] : "",
    }];
  });
}

function RecipeView({
  items,
  fridgeTitles,
  onAdd,
  onEdit,
  onDelete,
}: {
  items: Rec[];
  fridgeTitles: string[];
  onAdd: () => void;
  onEdit: (r: Rec) => void;
  onDelete: (r: Rec) => void;
}) {
  const [query, setQuery] = useState("");
  const [servings, setServings] = useState<Record<number, number>>({});
  const [openId, setOpenId] = useState<number | null>(null);
  const filtered = items.filter((r) => {
    if (!query) return true;
    return (
      r.title.includes(query) ||
      s(r.data, "tags").includes(query) ||
      ingredientsOf(r).some((i) => i.name.includes(query))
    );
  });

  return (
    <>
      <ViewHeader title="食谱本" count={items.length} color="#d99a06" onAdd={onAdd} />
      <p className="mt-2 text-sm text-[var(--dim)]">按冰箱里有的食材搜菜，份数一键缩放用量。</p>
      <SearchBox value={query} onChange={setQuery} label="按食材搜索食谱" placeholder="输入食材，如：菠菜、鸡蛋" />
      {fridgeTitles.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-[var(--dim)]">冰箱里有：</span>
          {[...new Set(fridgeTitles)].slice(0, 8).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setQuery(query === t ? "" : t)}
              aria-pressed={query === t}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                query === t ? "bg-[#d99a06] text-white" : "bg-[var(--surface)] shadow-sm"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <EmptyState text="把拿手菜记下来，下次照着做。" onAdd={onAdd} />
      ) : filtered.length === 0 ? (
        <p className="mt-6 text-center text-[var(--dim)]">没有用到「{query}」的食谱，换个食材试试。</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((r) => {
            const base = Math.max(1, num(r.data, "baseServings", 1));
            const serve = servings[r.id] ?? base;
            const ratio = serve / base;
            const ings = ingredientsOf(r);
            const open = openId === r.id;
            return (
              <li key={r.id} className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 font-bold">
                      {r.title}
                      <ExampleBadge show={r.isExample} />
                    </h3>
                    <p className="mt-0.5 text-sm text-[var(--dim)]">
                      {num(r.data, "minutes") > 0 && <>约 {num(r.data, "minutes")} 分钟 · </>}
                      {s(r.data, "tags")}
                      {s(r.data, "note") && <> · {s(r.data, "note")}</>}
                    </p>
                  </div>
                  <CardActions title={r.title} onEdit={() => onEdit(r)} onDelete={() => onDelete(r)} />
                </div>
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--surface-alt)] px-3 py-2">
                  <span className="text-sm text-[var(--dim)]">做几人份</span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`${r.title}减少一份`}
                      disabled={serve <= 1}
                      onClick={() => setServings((m) => ({ ...m, [r.id]: Math.max(1, serve - 1) }))}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm disabled:opacity-40"
                    >
                      <Minus size={17} />
                    </button>
                    <span className="min-w-14 text-center text-lg font-extrabold">{serve} 人份</span>
                    <button
                      type="button"
                      aria-label={`${r.title}增加一份`}
                      onClick={() => setServings((m) => ({ ...m, [r.id]: Math.min(20, serve + 1) }))}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm"
                    >
                      <Plus size={17} />
                    </button>
                  </span>
                </div>
                {ings.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {ings.map((ing, i) => (
                      <li
                        key={`${ing.name}-${i}`}
                        className={`rounded-full px-2.5 py-1 text-sm ${
                          query && ing.name.includes(query)
                            ? "bg-amber-100 font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                            : "bg-[var(--surface-alt)]"
                        }`}
                      >
                        {ing.name} {ing.amount > 0 ? `${fmtAmount(ing.amount * ratio)}${ing.unit}` : "适量"}
                      </li>
                    ))}
                  </ul>
                )}
                {s(r.data, "steps") && (
                  <>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : r.id)}
                      className="mt-3 text-sm font-semibold text-[#b97f04] dark:text-[#ffc94d]"
                    >
                      {open ? "收起做法" : "查看做法"}
                    </button>
                    {open && (
                      <p className="mt-2 whitespace-pre-line rounded-2xl bg-[var(--bg)] p-3 text-sm leading-relaxed">
                        {s(r.data, "steps")}
                      </p>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ---------- 新增 / 编辑表单 ---------- */

type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select" | "textarea";
  options?: string[];
  placeholder?: string;
  step?: string;
};

const FORM_DEFS: Record<ModuleKey, { titleLabel: string; titlePlaceholder: string; fields: FieldDef[] }> = {
  babyfood: {
    titleLabel: "辅食名称",
    titlePlaceholder: "如：胡萝卜泥",
    fields: [
      { key: "category", label: "营养类别", type: "select", options: BABY_CATEGORIES },
      { key: "portions", label: "盒数", type: "number", placeholder: "如：6" },
      { key: "unit", label: "单位", type: "text", placeholder: "盒" },
      { key: "frozenDate", label: "冷冻日期", type: "date" },
      { key: "expiryDate", label: "到期日期", type: "date" },
      { key: "nutrition", label: "主要营养", type: "text", placeholder: "如：铁、蛋白质" },
      { key: "note", label: "备注", type: "text", placeholder: "选填" },
    ],
  },
  price: {
    titleLabel: "商品名称",
    titlePlaceholder: "如：纸尿裤 L码（同名自动归组比价）",
    fields: [
      { key: "brand", label: "品牌", type: "text", placeholder: "选填" },
      { key: "spec", label: "规格", type: "text", placeholder: "如：54片/包" },
      { key: "store", label: "购买渠道", type: "text", placeholder: "如：京东、盒马、菜市场" },
      { key: "price", label: "价格（元）", type: "number", step: "0.01", placeholder: "如：89.00" },
      { key: "qty", label: "数量（算单价用）", type: "number", step: "0.01", placeholder: "如：54" },
      { key: "unit", label: "数量单位", type: "text", placeholder: "如：片、kg、枚" },
      { key: "date", label: "购买日期", type: "date" },
      { key: "note", label: "备注", type: "text", placeholder: "如：活动价" },
    ],
  },
  fridge: {
    titleLabel: "食材名称",
    titlePlaceholder: "如：菠菜",
    fields: [
      { key: "location", label: "摆放位置", type: "select", options: ["冷藏保鲜抽屉", "冷藏室上层", "冷藏室中层", "冷藏室下层", "冷藏门架", "冷冻室上层", "冷冻室下层", "常温储物柜"] },
      { key: "qty", label: "数量", type: "text", placeholder: "如：1把、500g" },
      { key: "expiryDate", label: "到期日期", type: "date" },
      { key: "dish", label: "打算做的菜", type: "text", placeholder: "如：蒜蓉菠菜" },
      { key: "note", label: "备注", type: "text", placeholder: "选填" },
    ],
  },
  clothes: {
    titleLabel: "衣服名称",
    titlePlaceholder: "如：白色基础T恤",
    fields: [
      { key: "brand", label: "品牌", type: "text", placeholder: "选填" },
      { key: "color", label: "颜色", type: "select", options: [...Object.keys(COLOR_HEX), "其他"] },
      { key: "size", label: "尺码", type: "text", placeholder: "如：L、80码" },
      { key: "season", label: "季节", type: "select", options: ["春季", "夏季", "秋季", "冬季", "春秋", "四季"] },
      { key: "status", label: "状态", type: "select", options: CLOTH_STATUSES },
      { key: "owner", label: "归属人", type: "text", placeholder: "如：我、宝宝、家人" },
      { key: "note", label: "备注", type: "text", placeholder: "如：放在衣柜顶层" },
    ],
  },
  recipe: {
    titleLabel: "菜名",
    titlePlaceholder: "如：番茄鸡蛋面",
    fields: [
      { key: "minutes", label: "用时（分钟）", type: "number", placeholder: "如：15" },
      { key: "baseServings", label: "以下用量是几人份", type: "number", placeholder: "如：2" },
      { key: "tags", label: "标签", type: "text", placeholder: "如：快手 家常" },
      { key: "steps", label: "做法步骤", type: "textarea", placeholder: "一步一行写清楚" },
      { key: "note", label: "备注", type: "text", placeholder: "选填" },
    ],
  },
};

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function RecordForm({
  module,
  record,
  saving,
  onClose,
  onSave,
}: {
  module: ModuleKey;
  record: Rec | null;
  saving: boolean;
  onClose: () => void;
  onSave: (title: string, data: Record<string, unknown>) => void;
}) {
  const def = FORM_DEFS[module];
  const meta = MODULES.find((m) => m.key === module);
  const [title, setTitle] = useState(record?.title ?? "");
  const [titleError, setTitleError] = useState("");
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of def.fields) {
      const v = record?.data[f.key];
      init[f.key] = typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
      if (!record && f.type === "date") init[f.key] = todayStr();
      if (!record && f.type === "select" && f.options?.[0]) init[f.key] = f.options[0];
    }
    if (!record && module === "babyfood") init["unit"] = "盒";
    if (!record && module === "recipe") init["baseServings"] = "2";
    return init;
  });
  const [ings, setIngs] = useState<Ingredient[]>(() =>
    record && module === "recipe"
      ? [...ingredientsOf(record), { name: "", amount: 0, unit: "" }]
      : [
          { name: "", amount: 0, unit: "" },
          { name: "", amount: 0, unit: "" },
          { name: "", amount: 0, unit: "" },
        ],
  );

  const submit = () => {
    if (!title.trim()) {
      setTitleError(`${def.titleLabel}不能为空`);
      return;
    }
    const data: Record<string, unknown> = {};
    for (const f of def.fields) {
      const raw = (values[f.key] ?? "").trim();
      data[f.key] = f.type === "number" ? (raw === "" ? 0 : Number(raw) || 0) : raw;
    }
    if (module === "recipe") {
      data["ingredients"] = ings.filter((i) => i.name.trim()).map((i) => ({
        name: i.name.trim(),
        amount: i.amount,
        unit: i.unit.trim(),
      }));
    }
    onSave(title.trim(), data);
  };

  const inputClass = "mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5";

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`${record ? "编辑" : "新增"}${meta?.label ?? ""}`}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">
            {record ? "编辑" : "新增"} · {meta?.label}
          </h2>
          <button type="button" aria-label="关闭表单" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)]">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-3">
          <label className="block text-sm font-medium">
            {def.titleLabel} *
            <input
              aria-label={def.titleLabel}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleError("");
              }}
              {...FIELDS.upsertRecord.title}
              placeholder={def.titlePlaceholder}
              className={inputClass}
            />
            {titleError && <span className="mt-1 block text-sm text-[var(--red)]">{titleError}</span>}
          </label>
          {def.fields.map((f) => (
            <label key={f.key} className="block text-sm font-medium">
              {f.label}
              {f.type === "select" ? (
                <select
                  aria-label={f.label}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className={inputClass}
                >
                  {(f.options ?? []).map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  aria-label={f.label}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  rows={5}
                  className={inputClass}
                />
              ) : (
                <input
                  aria-label={f.label}
                  type={f.type}
                  step={f.step}
                  inputMode={f.type === "number" ? "decimal" : undefined}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className={inputClass}
                />
              )}
            </label>
          ))}
          {module === "recipe" && (
            <fieldset>
              <legend className="text-sm font-medium">食材用量（按上面的人份）</legend>
              <div className="mt-2 space-y-2">
                {ings.map((ing, i) => (
                  <div key={i} className="grid grid-cols-[1fr_84px_64px_36px] gap-2">
                    <input
                      aria-label={`食材${i + 1}名称`}
                      value={ing.name}
                      onChange={(e) => setIngs((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      placeholder="食材名"
                      className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                    />
                    <input
                      aria-label={`食材${i + 1}用量`}
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={ing.amount === 0 ? "" : ing.amount}
                      onChange={(e) =>
                        setIngs((list) => list.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) || 0 } : x)))
                      }
                      placeholder="用量"
                      className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                    />
                    <input
                      aria-label={`食材${i + 1}单位`}
                      value={ing.unit}
                      onChange={(e) => setIngs((list) => list.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}
                      placeholder="单位"
                      className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                    />
                    <button
                      type="button"
                      aria-label={`删除食材${i + 1}`}
                      onClick={() => setIngs((list) => list.filter((_, j) => j !== i))}
                      className="flex items-center justify-center rounded-2xl bg-[var(--surface-alt)] text-[var(--red)]"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setIngs((list) => [...list, { name: "", amount: 0, unit: "" }])}
                className="mt-2 flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm font-medium"
              >
                <Plus size={15} /> 加一种食材
              </button>
            </fieldset>
          )}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="rounded-full bg-[var(--surface-alt)] py-3 font-medium">
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={submit}
            className="rounded-full py-3 font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: meta?.color ?? "#0e7a5f" }}
          >
            {saving ? "保存中…" : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
