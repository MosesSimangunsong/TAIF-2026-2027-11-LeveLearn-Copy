/** ADR-0019: REGULAR = Materi Biasa (alur lama), VIDEO = Materi Video. */
export type ChapterType = 'REGULAR' | 'VIDEO';

export const CHAPTER_TYPE_LABELS: Record<ChapterType, string> = {
  REGULAR: 'Materi Biasa',
  VIDEO: 'Materi Video',
};

export interface ChapterDto {
  id: number,
  name: string,
  description: string,
  level: number,
  courseId: number,
  isCheckpoint: number,
  type?: ChapterType,
  createdAt: string,
  updatedAt: string,
}

export interface AddChapterDto {
  name: string,
  description: string,
  courseId: number,
  type: ChapterType,
}

export interface UpdateChapterDto {
  name?: string,
  description?: string,
  isCheckpoint?: number,
}