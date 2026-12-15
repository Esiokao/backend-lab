import { reactive } from "vue";

// 購物車數量輸入的本地 draft。
//
// 背景(2026-11-30):輸入框原本 :value 單向綁 store 值,背景請求
// (followed/follows)在掛載後落地會觸發 re-render,把「編輯中」的
// DOM 值重設回 store 值——使用者(或 e2e)在頁面載入後立即輸入的
// 數字被靜默吃掉,Enter 讀到舊值變 no-op。
//
// 修法:編輯中的值存在 draft(reactive),綁定與提交都以 draft 為準;
// re-render 重畫輸入框時補上的也是 draft,編輯不再被背景更新打掉。
export function useQtyDraft() {
  const drafts = reactive<Record<number, string>>({});

  // 綁定值:有 draft 用 draft,否則用 store 值。
  function draftOf(productId: number, fallback: number): string {
    return drafts[productId] ?? String(fallback);
  }

  // @input:把編輯中的值記進 draft。
  function setDraft(productId: number, value: string): void {
    drafts[productId] = value;
  }

  // 丟棄編輯中草稿(+/- 按鈕、清除購物車等走 store 值的路徑用)。
  function clearDraft(productId: number): void {
    delete drafts[productId];
  }

  // @change(Enter/blur)提交:一律讀 draft,不讀 event.target——
  // 兩者之間 DOM 可能已被 re-render 換掉。
  // 有效且不等於 current 才送 apply;setQty 的庫存檢查/toast 留在上層。
  // 成功、無效、或 apply 拋錯,都清 draft(輸入框回歸 store 綁定)。
  async function commit(
    productId: number,
    current: number,
    apply: (value: number) => Promise<void>,
  ): Promise<void> {
    const raw = drafts[productId];
    if (raw === undefined) return;
    try {
      const value = Number(raw);
      const valid =
        Number.isInteger(value) && value >= 1 && value <= 100 && value !== current;
      if (valid) {
        await apply(value);
      }
    } finally {
      clearDraft(productId);
    }
  }

  return { draftOf, setDraft, clearDraft, commit };
}
