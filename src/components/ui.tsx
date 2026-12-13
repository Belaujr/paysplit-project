"use client";
import { useEffect, type ReactNode } from "react";

export const inputCls = "h-12 w-full rounded-xl border border-[#D0D5DD] bg-white px-4 text-[14px] text-[#101828] outline-none placeholder:text-[#98A2B3] focus:border-[#33A6F6] focus:ring-4 focus:ring-[#33A6F6]/15 disabled:bg-[#F2F4F7]";
export const primaryBtn = "h-12 rounded-xl bg-[#33A6F6] px-5 text-[14px] font-medium text-white transition hover:bg-[#1F96EA] disabled:cursor-not-allowed disabled:opacity-60";
export const outlineBtn = "h-12 rounded-xl border border-[#D0D5DD] bg-white px-5 text-[14px] text-[#344054] transition hover:bg-[#F9FAFB] disabled:opacity-60";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="relative max-h-[calc(100vh-2rem)] w-full max-w-[520px] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-5 top-5 text-[#667085]">✕</button>
        <h2 className="text-center text-[18px] font-medium">{title}</h2>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (<div><label htmlFor={htmlFor} className="mb-1.5 block text-[12px] font-medium text-[#344054]">{label}</label>{children}</div>);
}

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{children}</p>
);

export async function api<T = any>(url: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, { method: init?.method ?? "GET", headers: { "Content-Type": "application/json", ...init?.headers }, body: init?.body ? JSON.stringify(init.body) : undefined });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}
