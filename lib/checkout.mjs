import { checkoutTimestamp, duplicateIsbnError } from './rules.mjs'
import { conditions as validConditions, dueFor, issueTerms } from './settings.mjs'

export function prepareCheckout({student, settings, codes, conditions, copies, active, issuedBy, newId}) {
  if (!student) return {ok:false,error:'Student not found'}
  if (!Array.isArray(codes) || !codes.length || codes.some(code=>typeof code !== 'string' || !code.trim())) {
    return {ok:false,error:'Enter at least one valid copy code.'}
  }
  if (conditions !== undefined && (!Array.isArray(conditions) || conditions.length !== codes.length)) {
    return {ok:false,error:'Select a condition for every book.'}
  }
  const checkoutDate = checkoutTimestamp()
  const dueDate = dueFor(settings,student.grade,checkoutDate.slice(0,10))
  const byCode = new Map(copies.map(copy=>[copy.code,copy]))
  const rentals = []
  const pending = []
  for (const code of codes) {
    const copy = byCode.get(code)
    if (!copy || copy.status !== 'available') return {ok:false,error:`Copy ${code} is unavailable or unknown.`}
    const requiresReturn = Number(copy.returnable ?? 1)
    if (requiresReturn && dueDate < checkoutDate.slice(0,10)) {
      return {ok:false,error:'Grade deadline has passed. Update Settings before issuing returnable books.'}
    }
    const condition = conditions === undefined ? copy.condition : conditions[rentals.length]
    if (typeof condition !== 'string' || !validConditions.includes(condition)) {
      return {ok:false,error:`Select a valid condition for copy ${code}.`}
    }
    const duplicate = duplicateIsbnError(copy.isbn,active)
    if (duplicate) return {ok:false,error:duplicate}
    if (duplicateIsbnError(copy.isbn,pending)) {
      return {ok:false,error:`ISBN ${copy.isbn} appears more than once. Remove copy ${code} or the other copy.`}
    }
    pending.push({copyCode:code,isbn:copy.isbn})
    rentals.push({
      id:newId(),copyCode:code,bookId:copy.bookId,studentId:student.id,checkoutDate,issuedBy,requiresReturn,dueDate:requiresReturn ? dueDate : null,
      checkoutCondition:condition,terms:issueTerms(settings),
      returnDate:null,returnCondition:null,damageFee:0,lateFee:0,status:'active'
    })
  }
  return {ok:true,student,dueDate:rentals.some(r=>r.requiresReturn) ? dueDate : null,rentals,rental:rentals[0]}
}
