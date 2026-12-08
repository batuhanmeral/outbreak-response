"use client";

import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { useApp } from "@/store/app";

export function NoticeBar() {
  const t = useTranslations();
  const notice = useApp((s) => s.notice);
  const notify = useApp((s) => s.notify);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(null), 7000);
    return () => clearTimeout(timer);
  }, [notice, notify]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
      {notice && (
        <p className="pointer-events-auto flex max-w-xl items-center gap-3 rounded-md bg-ink py-2 pr-2 pl-4 text-paper shadow-lg">
          {t(`notice.${notice.key}`, { detail: notice.detail ?? "" })}
          <button type="button" className="rounded-md px-2 py-1 font-semibold underline focus-visible:outline-paper" onClick={() => notify(null)}>
            {t("menu.close")}
          </button>
        </p>
      )}
    </div>
  );
}
