export const pinPattern = '[0-9]{13}'
export const studentIdPattern = '[0-9]{8}'

const pin = new RegExp('^' + pinPattern + '$')
const studentId = new RegExp('^' + studentIdPattern + '$')

export function identifierError(id, studentNumber) {
  if (typeof id !== 'string' || !pin.test(id)) return 'PIN must contain exactly 13 digits.'
  if (typeof studentNumber !== 'string' || !studentId.test(studentNumber)) {
    return 'Student ID must contain exactly 8 digits.'
  }
  return null
}
