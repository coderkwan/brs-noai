export function classNameFor(grade) {
  return String(grade ?? '').trim().toUpperCase().replace(/^(\d+)\s+([A-Z]+)$/, '$1$2')
}

export function gradeFor(grade) {
  const label = classNameFor(grade)
  return label.match(/^(\d+)[A-Z]+$/)?.[1] ?? label
}

export function gradeGroups(counts) {
  const groups = new Map()
  for (const {grade,count} of counts) {
    const year = gradeFor(grade)
    const label = classNameFor(grade)
    if (!groups.has(year)) groups.set(year,{grade:year,count:0,classes:new Map()})
    const group = groups.get(year)
    group.count += count
    group.classes.set(label,(group.classes.get(label) ?? 0) + count)
  }
  const compare = (a,b) => a.localeCompare(b,'en',{numeric:true})
  return Array.from(groups.values(), ({grade,count,classes})=>({
    grade,count,classes:[...classes].sort(([a],[b])=>compare(a,b))
  })).sort((a,b)=>a.grade && b.grade ? compare(a.grade,b.grade) : Number(!a.grade)-Number(!b.grade))
}

export function matchesGrade(value,{grade,section}) {
  return (grade == null || gradeFor(value) === gradeFor(grade)) &&
    (section == null || classNameFor(value) === classNameFor(section))
}
