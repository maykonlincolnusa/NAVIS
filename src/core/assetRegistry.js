export class AssetRegistry {
  constructor(model) {
    this.vessel = model.vessel;
    this.assets = new Map(model.assets.map((asset) => [asset.id, Object.freeze({ ...asset })]));
  }

  get(id) {
    return this.assets.get(id);
  }

  has(id) {
    return this.assets.has(id);
  }

  list() {
    return [...this.assets.values()];
  }
}
