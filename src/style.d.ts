declare module "*.css";
declare module "*.png" {
  const data: string;
  export default data;
}
declare module "*.json" {
  const data: any;
  export default data;
}
