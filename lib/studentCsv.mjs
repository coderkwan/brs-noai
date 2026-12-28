import { identifierError } from './studentIds.mjs'

const headers = new Map([
  ['pin','id'], ['name','name'], ['fullname','name'], ['studentid','studentNumber'],
  ['studentnumber','studentNumber'], ['parentphone','parentPhone'], ['grade','grade']
])

// Track physical line numbers even when a quoted field contains a newline.
function* records(csv) {
  let fields = [], value = '', quoted = false, closed = false, line = 1, start = 1
  for (let i = 0; i <= csv.length; i++) {
    const c = csv[i] ?? '\n'
    if (quoted) {
      if (c === '"') {
        if (csv[i+1] === '"') { value += '"'; i++ }
        else { quoted = false; closed = true }
      } else {
        if (c === '\n') line++
        value += c
      }
    } else if (c === ',' || c === '\n' || c === '\r') {
      fields.push(value.trim())
      value = ''
      closed = false
      if (c === ',') {
        if (fields.length >= 5) throw Error(`Row ${start} has too many columns.`)
        continue
      }
      if (fields.length > 1 || fields[0]) yield {line:start,fields}
      fields = []
      if (c === '\r' && csv[i+1] === '\n') i++
      start = ++line
    } else if (c === '"' && !value && !closed) quoted = true
    else if (closed || c === '"') throw Error(`Check quotation marks on row ${start}.`)
    else value += c
  }
  if (quoted) throw Error(`Unclosed quotation mark on row ${start}.`)
}

export function parseStudents(csv) {
  if (typeof csv !== 'string' || !csv.trim()) throw Error('Choose a CSV file with a header and student records.')
  if (Buffer.byteLength(csv) > 1048576) throw Error('Choose a CSV file up to 1 MB.')
  if (/[\u0000\uFFFD]/.test(csv)) throw Error('Save the file as UTF-8 CSV and try again.')
  let keys
  const students = []
  for (const {line,fields} of records(csv.replace(/^\uFEFF/,''))) {
    if (!keys) {
      keys = fields.map(label=>headers.get(label.toLowerCase().replace(/[ _-]/g,'')))
      if (keys.includes(undefined) || new Set(keys).size !== keys.length ||
          !['id','name','studentNumber'].every(key=>keys.includes(key))) {
        throw Error('Use PIN, Name and Student ID as headers. Parent phone and Grade are optional. Use each column once.')
      }
      continue
    }
    if (students.length >= 5000) throw Error('Split the file into batches of up to 5,000 students.')
    if (fields.length !== keys.length) throw Error(`Row ${line} must contain ${keys.length} columns.`)
    const row = Object.fromEntries(keys.map((key,i)=>[key,fields[i]]))
    students.push({line,grade:'',parentPhone:'',...row})
  }
  if (!students.length) throw Error('Add at least one student below the header.')
  return students
}

export function checkStudents(students, existing) {
  const pins = new Set(existing.map(s=>s.id))
  const numbers = new Set(existing.map(s=>s.studentNumber))
  const seenPins = new Map(), seenNumbers = new Map()
  const errors = []
  for (const {id,studentNumber,name,line} of students) {
    const invalid = identifierError(id,studentNumber)
    if (invalid) errors.push(`Row ${line}: ${invalid}`)
    if (!name) errors.push(`Row ${line}: Full name is required.`)
    for (const [field,value,known,seen] of [['PIN',id,pins,seenPins],['Student ID',studentNumber,numbers,seenNumbers]]) {
      if (!value) continue
      if (known.has(value)) errors.push(`Row ${line}: ${field} already exists in Students.`)
      if (seen.has(value)) errors.push(`Row ${line}: ${field} repeats row ${seen.get(value)}.`)
      else seen.set(value,line)
    }
  }
  if (errors.length) return {ok:false,error:'Correct the CSV and choose it again. No students were added.',errors}
  return {ok:true,count:students.length}
}
