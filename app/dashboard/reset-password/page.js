import ResetPasswordPageClient from './page-client'

export default async function ResetPasswordPage(props) {
  const searchParams = await props.searchParams
  const token = searchParams?.token ?? ''
  return <ResetPasswordPageClient token={token} />
}
