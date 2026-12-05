// Нормализация для поиска слов (как в кроссворде):
// - NFC сохраняет диакритику (ä/ö/ü, é/è/ç, й)
// - toUpperCase().toLowerCase() разворачивает немецкую ß → SS → ss
// - ё/Ё приравнивается к е/Е
export function splitWordSearchCells(text: string): string[] {
  return [...text.normalize('NFC').trim().toUpperCase()]
}

export function wordSearchCellKey(cell: string): string {
  return cell.normalize('NFC').toUpperCase().toLowerCase().replace(/ё/g, 'е')
}

export function wordSearchKey(text: string): string {
  return text.normalize('NFC').trim().toUpperCase().toLowerCase().replace(/ё/g, 'е')
}
