import { redirect } from 'next/navigation'
import { deepseekConfigured } from '@/lib/ai/deepseek'
import { isAdmin } from '@/lib/admin/session'
import { readContent, storeInfo } from '@/lib/admin/store'
import { Dashboard } from './_components/dashboard'

export default async function AdminPage() {
  if (!(await isAdmin())) redirect('/admin/login')
  const { content, source } = await readContent()
  return <Dashboard initial={content} source={source} store={storeInfo()} aiEnabled={deepseekConfigured()} />
}
