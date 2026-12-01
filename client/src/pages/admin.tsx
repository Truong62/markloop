import { PageTitle } from '@/components/page-title'
import { AdminLayout } from '@/pages/admin/admin-layout'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

export default function Admin() {
  const { t } = useTranslation()

  return (
    <>
      <PageTitle title={t('admin.title')} />
      <AdminLayout>
        <Outlet />
      </AdminLayout>
    </>
  )
}
