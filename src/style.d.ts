declare module "*.css";
/** Piece pictures with their look drawn in, see scripts/pieces.mjs. */
declare module "*.png?muted" {
  const data: string;
  export default data;
}
declare module "*.png?raised" {
  const data: string;
  export default data;
}
declare module "*.json" {
  const data: any;
  export default data;
}
