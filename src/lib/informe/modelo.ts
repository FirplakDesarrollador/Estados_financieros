// Filas de los estados con la estructura del informe de Junta. Las usan tanto las páginas de la app
// como las hojas del Excel, para que las dos se vean igual.
//
// celdas: valores de cada columna numérica, en el orden de las columnas del estado.
//   - columnas de dinero: pesos (la vista los muestra en miles)
//   - columnas de %: fracción (0.125 = 12,5)
//   - null: celda vacía

export type TipoFila =
  | "seccion" // título de sección (VENTAS, GASTOS OPERATIVOS…)
  | "espacio" // fila en blanco
  | "detalle" // renglón normal
  | "rubro" // renglón en negrilla sin línea (rubros del costo)
  | "subtotal" // negrilla con línea arriba
  | "total" // negrilla con línea arriba
  | "utilidad"; // resultado destacado: fondo gris y doble línea

export type FilaInforme = {
  tipo: TipoFila;
  codigo?: string;
  label: string;
  celdas: (number | null)[];
};

export type TipoColumna = "miles" | "pct";

export type ColumnaInforme = {
  tipo: TipoColumna;
  arriba?: string; // línea superior del encabezado (mes, "Variación"…)
  abajo: string | number; // línea inferior (año, "$", "%")
};

export const fila = (tipo: TipoFila, label = "", celdas: (number | null)[] = [], codigo?: string): FilaInforme => ({
  tipo,
  label,
  celdas,
  ...(codigo ? { codigo } : {}),
});

// Participación o variación relativa; null si la base es 0.
export const fraccion = (a: number, base: number): number | null => (base === 0 ? null : a / base);
