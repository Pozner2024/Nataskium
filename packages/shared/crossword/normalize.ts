// Нормализация для кроссворда:
// - NFC сохраняет диакритику (ä/ö/ü, é/è/ç, й)
// - toUpperCase().toLowerCase() разворачивает немецкую ß → SS → ss
// - ё/Ё приравнивается к е/Е (стандарт русских кроссвордов и мобильных клавиатур)
export function splitCrosswordCells(text: string): string[] {
  return [...text.normalize('NFC').trim().toUpperCase()]
}

export function crosswordCellKey(cell: string): string {
  return cell.normalize('NFC').toUpperCase().toLowerCase().replace(/ё/g, 'е')
}

export function crosswordKey(text: string): string {
  return text.normalize('NFC').trim().toUpperCase().toLowerCase().replace(/ё/g, 'е')
}
