// A sample picture drawn on the spot, for people who have no image handy.
export function makeSample(): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 900
  const c = canvas.getContext('2d')!
  const sky = c.createLinearGradient(0, 0, 0, 900)
  sky.addColorStop(0, '#263238')
  sky.addColorStop(1, '#b0bec5')
  c.fillStyle = sky
  c.fillRect(0, 0, 1200, 900)

  const sun = c.createRadialGradient(700, 270, 20, 760, 330, 240)
  sun.addColorStop(0, '#ffffff')
  sun.addColorStop(0.45, '#ffab40')
  sun.addColorStop(1, '#8a4b12')
  c.fillStyle = sun
  c.beginPath()
  c.arc(760, 330, 220, 0, Math.PI * 2)
  c.fill()

  const ridge = (color: string, points: [number, number][]) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 900)
    points.forEach(([x, y]) => c.lineTo(x, y))
    c.lineTo(1200, 900)
    c.fill()
  }
  ridge('#546a76', [[0, 620], [220, 420], [420, 600], [640, 460], [900, 660], [1060, 520], [1200, 600]])
  ridge('#212121', [[0, 760], [180, 640], [360, 780], [600, 590], [820, 790], [1020, 700], [1200, 770]])

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], 'sample-sunset.png', { type: 'image/png' }))
      else reject(new Error('no sample'))
    }, 'image/png')
  })
}
