import PhotographerUploadPageClient from '@/components/photographer-upload-page-client'

export const metadata = {
  title: 'Private Upload — SnapRooms',
  description: 'Secure private upload for professional files.',
}

export default async function PhotographerUploadPage(props) {
  const params = await props.params
  const { token } = params
  return <PhotographerUploadPageClient token={token} />
}
