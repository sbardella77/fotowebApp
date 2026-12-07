import SetupPasswordPageClient from './page-client'

export default async function SetupPasswordPage(props) {
  const searchParams = await props.searchParams
  const token = searchParams?.token ?? ''
  return <SetupPasswordPageClient token={token} />
}
