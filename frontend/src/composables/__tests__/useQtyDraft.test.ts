import { beforeEach, describe, expect, it, vi } from "vitest";

import { useQtyDraft } from "../useQtyDraft";

// 購物車數量輸入的 race 修復(2026-11-30):輸入框的值必須由本地 draft
// 持有,而不是讓背景 re-render 直接重設 DOM。commit 一律讀 draft,
// 不讀 event.target——背景 re-render 可能在 fill 與 Enter 之間換掉 DOM。
//
// 對應 e2e:tests/guest/cart-qty-settle.spec.ts 的確定性交錯測試。

describe("useQtyDraft", () => {
  let drafts: ReturnType<typeof useQtyDraft>;

  beforeEach(() => {
    drafts = useQtyDraft();
  });

  it("draft 存在時,綁定值用 draft 而非 store 值(編輯中不被 re-render 打掉)", () => {
    drafts.setDraft(1, "99");
    expect(drafts.draftOf(1, 1)).toBe("99");
    // store 刷新後(item.quantity 變了),沒有 draft 的列照常用 store 值
    expect(drafts.draftOf(2, 3)).toBe("3");
  });

  it("commit 送出 draft 值(不是 current),送出後清 draft", async () => {
    drafts.setDraft(1, "99");
    const apply = vi.fn().mockResolvedValue(undefined);

    await drafts.commit(1, /* current */ 1, apply);

    expect(apply).toHaveBeenCalledWith(99);
    expect(drafts.draftOf(1, 1)).toBe("1"); // 回歸 store 綁定
  });

  it("draft 等於 current 時 no-op(但仍清 draft)", async () => {
    drafts.setDraft(1, "1");
    const apply = vi.fn();

    await drafts.commit(1, 1, apply);

    expect(apply).not.toHaveBeenCalled();
    expect(drafts.draftOf(1, 1)).toBe("1");
  });

  it("非整數、<1、>100 一律不送出", async () => {
    const apply = vi.fn();

    for (const bad of ["abc", "0", "-3", "1.5", "101", ""]) {
      drafts.setDraft(1, bad);
      await drafts.commit(1, 1, apply);
    }

    expect(apply).not.toHaveBeenCalled();
  });

  it("沒有 draft 時 commit 是 no-op", async () => {
    const apply = vi.fn();

    await drafts.commit(1, 1, apply);

    expect(apply).not.toHaveBeenCalled();
  });

  it("apply 失敗仍清 draft(還原輸入框,錯誤交由上層 toast)", async () => {
    drafts.setDraft(1, "99");
    const apply = vi.fn().mockRejectedValue(new Error("network"));

    await expect(drafts.commit(1, 1, apply)).rejects.toThrow("network");
    expect(drafts.draftOf(1, 1)).toBe("1");
  });

  it("clearDraft 直接丟棄編輯中草稿(+/- 按鈕走 store 值)", () => {
    drafts.setDraft(1, "99");
    drafts.clearDraft(1);
    expect(drafts.draftOf(1, 1)).toBe("1");
  });
});
