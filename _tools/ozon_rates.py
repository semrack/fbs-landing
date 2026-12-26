"""Подготовить матрицу РФ. Нужен openpyxl.
python _tools/ozon_rates.py logistics.xlsx 2026-12-24 https://cdn.ozone.ru/...xlsx
После сверки обновите дату, ссылку на XLSX, примеры и версию скрипта в HTML.
"""
import json
import sys
from datetime import date
from pathlib import Path
from openpyxl import load_workbook

file, start, source = sys.argv[1:]
book = load_workbook(file, read_only=True, data_only=True)
sheet = book['Логистика РФ']
header = next(sheet.iter_rows(min_row=3, max_row=3, values_only=True))
if header[1:6] != ('Объём товара', 'Кластер отправления', 'Кластер доставки',
                   'Для товаров до 300 руб.', 'Для товаров свыше 300 руб.'):
    raise ValueError('Изменились столбцы или ценовые диапазоны')
defaults = list(book['Тарифы по умолчанию'].iter_rows(min_row=4, values_only=True))
labels = [row[1] for row in defaults]
bounds = [float(label.split('-')[1].split()[0].replace(',', '.')) for label in labels[:-1]]
if bounds != sorted(set(bounds)) or not labels[-1].startswith('От '):
    raise ValueError('Проверьте диапазоны объёма')
routes = {}
for row in sheet.iter_rows(min_row=4, values_only=True):
    size, origin, destination, cheap, normal = row[1:6]
    rates = routes.setdefault(origin, {}).setdefault(destination, {})
    if not origin or not destination or size in rates:
        raise ValueError(row)
    rates[size] = [cheap, normal]

def pack(pairs):
    values = [v for pair in pairs for v in pair]
    if len(values) != 2 * len(labels) or not all(isinstance(v, (int, float)) and v >= 0 for v in values):
        raise ValueError('Неполная тарифная сетка')
    return values

data = dict(start=date.fromisoformat(start).isoformat(), source=source, bounds=bounds,
            fallback=pack(row[2:4] for row in defaults), routes={})
for origin, dests in sorted(routes.items()):
    data['routes'][origin] = {}
    for dest, grid in sorted(dests.items()):
        if set(grid) != set(labels):
            raise ValueError((origin, dest))
        data['routes'][origin][dest] = pack(grid[label] for label in labels)
out = Path(__file__).resolve().parents[1] / 'assets' / 'ozon-rates.js'
payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('],', '],\n')
out.write_text('window.ozonRates = ' + payload + ';\n', encoding='utf-8')
print(sum(map(len, routes.values())), 'маршрутов,', len(labels), 'интервалов')
