import { parseReadings } from './readings'
import { calendar } from './calendar'

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const text = await file.text()
    const result = /\.ics$/i.test(file.name) ? { calendar: calendar(text) } : parseReadings(text)
    self.postMessage({ result })
  } catch {
    self.postMessage({
      error:
        'Import failed. Check the headers, dates or calendar time zones. Try a smaller export.',
    })
  }
}
