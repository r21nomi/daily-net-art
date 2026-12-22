"use client";

import { useTransition } from "react";

type Props = { action: () => Promise<void>; label: string; confirmation: string };

export function DeleteButton({ action, label, confirmation }: Props) {
  const [pending, startTransition] = useTransition();
  const onClick = () => {
    if (window.confirm(confirmation)) startTransition(action);
  };
  return <button type="button" className="btn danger" disabled={pending} onClick={onClick}>{label}</button>;
}
