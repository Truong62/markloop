export interface ElementHover {
  sel: string
  x: number
  y: number
  w: number
  h: number
}

export interface ElementPick extends ElementHover {
  text: string
  sx: number
  sy: number
  cx: number
  cy: number
}
