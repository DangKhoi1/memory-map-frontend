export interface PassportBadge {
  id: string;
  label: string;
  description: string;
  target: number;
  unlocked: boolean;
}

const BADGE_MILESTONES: Array<{
  id: string;
  label: string;
  description: string;
  target: number;
}> = [
  { id: "first-step", label: "Khởi hành", description: "Ghi dấu tỉnh đầu tiên", target: 1 },
  { id: "explorer-3", label: "Khám phá", description: "Đặt chân tới 3 tỉnh thành", target: 3 },
  { id: "nomad-10", label: "Lữ khách", description: "Chinh phục 10 tỉnh thành", target: 10 },
  { id: "vietnam-20", label: "Xuyên Việt", description: "Đi qua 20 tỉnh thành", target: 20 },
  { id: "master-34", label: "Toàn cảnh", description: "Đủ dấu ấn 34/34 tỉnh thành", target: 34 },
];

export function computePassportBadges(
  visitedCount: number,
  totalProvinces = 34
): {
  badges: PassportBadge[];
  unlockedCount: number;
  nextMilestone: PassportBadge | null;
} {
  const safeCount = Math.max(0, visitedCount);
  const badges = BADGE_MILESTONES.map((m) => {
    const target = Math.min(m.target, totalProvinces);
    return {
      ...m,
      target,
      unlocked: safeCount >= target,
    };
  });
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const nextMilestone = badges.find((b) => !b.unlocked) ?? null;
  return { badges, unlockedCount, nextMilestone };
}
