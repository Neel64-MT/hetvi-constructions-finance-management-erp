import { apiDownload, apiRequest, apiUpload, type UploadOptions } from '../client'
import type { StoredFileDto } from '../commonTypes'

export async function uploadFile(
  file: File,
  options: Omit<UploadOptions, 'module'> & { module?: string } = {},
): Promise<StoredFileDto> {
  const formData = new FormData()
  formData.append('file', file)
  return apiUpload<StoredFileDto>('/files/upload', formData, options)
}

export async function getFile(id: string): Promise<StoredFileDto> {
  return apiRequest<StoredFileDto>(`/files/${id}`)
}

export async function downloadFile(id: string) {
  return apiDownload(`/files/${id}/download`)
}

export async function deleteFile(id: string): Promise<{ id: string }> {
  return apiRequest<{ id: string }>(`/files/${id}`, { method: 'DELETE' })
}
