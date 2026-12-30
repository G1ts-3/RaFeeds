import { describe, expect, it } from 'vitest'
import { bytes, summary } from '../../src/features/save'
describe('unduhan', () => {
  it('ringkasan hasil', () => {
    expect(summary([{ state: 'done' }])).toBe('Tersimpan di Galeri, album RaFeeds.')
    expect(summary([{ state: 'done', audio: true }])).toBe('Tersimpan di folder Musik, RaFeeds.')
    expect(summary([{ state: 'done' }, { state: 'exists' }])).toBe(
      '1 media tersimpan di Galeri, album RaFeeds.',
    )
    expect(summary([{ state: 'exists' }])).toBe('Sudah ada di Galeri, album RaFeeds.')
    expect(summary([{ state: 'done' }, { state: 'network' }])).toBe('1 unduhan gagal.')
    expect(summary([{ state: 'space' }])).toContain('Ruang')
    expect(summary([{ state: 'cancelled' }])).toBe('Unduhan dibatalkan.')
  })
  it('ukuran', () => {
    expect(bytes(3.7 * 2 ** 30)).toBe('3,7 GB')
    expect(bytes(5 * 2 ** 20)).toBe('5 MB')
    expect(bytes(128 * 1024)).toBe('128 KB')
    expect(bytes(480)).toBe('480 B')
  })
})
