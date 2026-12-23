"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePage, requireSignedIn } from "@/lib/auth/access";
import { forgetMemo } from "@/lib/memoryCache";

const SETTING_ID = 1;
const PAGE_KEY = "update-tally-date";
const PAGE_PATH = "/update/tally-date";

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function utcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Saved Tally Entry Date as YYYY-MM-DD, or null if none has been set. */
export async function getTallyEntryDate(): Promise<string | null> {
  await requireSignedIn();
  const row = await prisma.tallyEntryDateSetting.findUnique({
    where: { id: SETTING_ID },
    select: { date: true },
  });
  return row ? utcDayKey(row.date) : null;
}

export async function saveTallyEntryDate(
  date: string,
): Promise<{ date: string }> {
  await requirePage(PAGE_KEY);
  const trimmed = date.trim();
  if (!isIsoDate(trimmed)) {
    throw new Error("Select a valid date");
  }

  const row = await prisma.tallyEntryDateSetting.upsert({
    where: { id: SETTING_ID },
    create: {
      id: SETTING_ID,
      date: new Date(`${trimmed}T00:00:00.000Z`),
    },
    update: {
      date: new Date(`${trimmed}T00:00:00.000Z`),
    },
    select: { date: true },
  });

  forgetMemo("home:latest-activity");
  revalidatePath(PAGE_PATH);
  revalidatePath("/");

  return { date: utcDayKey(row.date) };
}
