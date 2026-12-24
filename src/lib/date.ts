/**
 * 오늘부터 날짜(YYYY-MM-DD)까지 남은 일수. 지났으면 음수.
 * new Date('YYYY-MM-DD') 는 UTC 자정(한국 오전 9시)이라 그대로 빼면 오전 9시 전에 하루가 더 나온다.
 */
export function daysUntil(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(year, month - 1, day).getTime() - today.getTime()) / 86400000);
}
