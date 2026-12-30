const BASE = ['#3FB8AF', '#F5A524', '#F2705E', '#5AA9E6', '#C9D46C', '#E58FB5', '#9B8CF0', '#4FD1A5', '#F0A06A', '#7CC4F2']

export function processColor(pid: string) {
  const n = Number(pid.replace(/\D/g, '')) || 1
  const i = n - 1
  if (i < BASE.length) return BASE[i]
  const hue = Math.round((i * 137.508) % 360)
  return `hsl(${hue} 62% 62%)`
}
