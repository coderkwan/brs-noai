import { requireSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'
import { today } from '@/lib/rules.mjs'
import SettingsForm from './SettingsForm'

export default async function SettingsPage() {
  await requireSession()
  const db = await getDatabase()
  return <SettingsForm initial={await db.getSettings()} date={today()} />
}
