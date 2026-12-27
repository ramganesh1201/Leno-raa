import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useState, useRef } from "react";
import { Plus, Search, Edit3, Trash2, Package, UploadCloud, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAdminProductsActions } from "@/hooks/useAdminProducts";
import { resolveImageUrl } from "@/lib/imageResolver";
import { collections } from "@/lib/catalog";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/products")({
  component: AdminProductsPage,
});

function AdminProductsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Full editable product form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("Handmade Herbal Cold Process Soap");
  const [collection, setCollection] = useState("radiance");
  const [tagline, setTagline] = useState("");
  const [price, setPrice] = useState("");
  const [weight, setWeight] = useState("");
  const [packaging, setPackaging] = useState("");
  const [stock, setStock] = useState("");
  const [status, setStatus] = useState("active");
  const [featured, setFeatured] = useState(false);
  const [description, setDescription] = useState("");
  const [primaryImage, setPrimaryImage] = useState("");
  const [galleryImages, setGalleryImages] = useState("");
  const [ingredientsText, setIngredientsText] = useState("");

  const { createProduct, updateProduct, deleteProduct } = useAdminProductsActions();

  const { data: products, isLoading } = useQuery({
    queryKey: ["admin_products"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const filteredProducts = (products || []).filter((product: any) => {
    const meta = (product.ui_metadata as any) || {};
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      product.name.toLowerCase().includes(q) ||
      product.slug.toLowerCase().includes(q) ||
      (meta.category || "").toLowerCase().includes(q) ||
      (meta.collection || "").toLowerCase().includes(q);
    const matchesStatus =
      statusFilter === "all" || (product.status || "active").toLowerCase() === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const resetForm = () => {
    setEditingProduct(null);
    setName("");
    setSlug("");
    setCategory("Handmade Herbal Cold Process Soap");
    setCollection("radiance");
    setTagline("");
    setPrice("");
    setWeight("");
    setPackaging("");
    setStock("0");
    setStatus("active");
    setFeatured(false);
    setDescription("");
    setPrimaryImage("");
    setGalleryImages("");
    setIngredientsText("");
  };

  const openAddModal = () => {
    resetForm();
    setIsAddModalOpen(true);
  };

  const openEditModal = (product: any) => {
    const meta = (product.ui_metadata as any) || {};
    setEditingProduct(product);
    setName(product.name || "");
    setSlug(product.slug || "");
    setCategory(meta.category || "Handmade Herbal Cold Process Soap");
    setCollection(meta.collection || "radiance");
    setTagline(meta.tagline || "");
    setPrice(product.price?.toString() ?? "0");
    setWeight(meta.weight || "");
    setPackaging(meta.packaging || "");
    setStock(product.stock?.toString() ?? "0");
    setStatus(product.status || "active");
    setFeatured(Boolean(product.featured));
    setDescription(product.description || "");
    setPrimaryImage(meta.image || "");
    setGalleryImages(Array.isArray(meta.images) ? meta.images.join("\n") : "");
    setIngredientsText(Array.isArray(meta.ingredients) ? meta.ingredients.join(", ") : "");
    setIsAddModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const safeName = `${slug || "product"}-${Date.now()}.${file.name.split(".").pop()}`;
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(safeName, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("product-images").getPublicUrl(safeName);
      if (!primaryImage) {
        setPrimaryImage(data.publicUrl);
      } else {
        setGalleryImages((prev) => (prev ? `${prev}\n${data.publicUrl}` : data.publicUrl));
      }
      toast.success("Image uploaded successfully");
    } catch (err: any) {
      toast.error(
        err?.message ||
          "Upload failed — check that the 'product-images' bucket exists or paste an image URL.",
      );
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !slug.trim()) {
      toast.error("Please fill in Product Name and Slug.");
      return;
    }

    const parsedIngredients = ingredientsText
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedGallery = galleryImages
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const existingMeta = (editingProduct?.ui_metadata as any) || {};
    const ui_metadata = {
      ...existingMeta,
      category: category.trim(),
      collection,
      collections: Array.isArray(existingMeta.collections)
        ? [...new Set([collection, ...existingMeta.collections])]
        : [collection],
      tagline: tagline.trim(),
      weight: weight.trim(),
      packaging: packaging.trim(),
      ingredients: parsedIngredients,
      image: primaryImage.trim(),
      images: parsedGallery.length > 0 ? parsedGallery : primaryImage.trim() ? [primaryImage.trim()] : [],
    };

    try {
      const numericPrice = Math.max(0, parseFloat(price || "0") || 0);
      const numericStock = Math.max(0, parseInt(stock || "0", 10) || 0);

      if (editingProduct) {
        await updateProduct.mutateAsync({
          id: editingProduct.id,
          updates: {
            name: name.trim(),
            slug: slug.trim(),
            price: numericPrice,
            stock: numericStock,
            description: description.trim(),
            status,
            featured,
            ui_metadata,
          } as any,
        });
        toast.success("Product updated");
      } else {
        await createProduct.mutateAsync({
          name: name.trim(),
          slug: slug.trim(),
          price: numericPrice,
          stock: numericStock,
          description: description.trim(),
          status,
          featured,
          new_arrival: true,
          rating: 0,
          review_count: 0,
          seo_metadata: {},
          ui_metadata,
        } as any);
        toast.success("Product created");
      }
      setIsAddModalOpen(false);
    } catch (e: any) {
      toast.error("Error saving product: " + e.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this product? Prefer setting status to 'inactive' to preserve historical orders.")) {
      try {
        await deleteProduct.mutateAsync(id);
        toast.success("Product deleted");
      } catch (e: any) {
        toast.error("Error deleting product: " + e.message);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-neutral-500 mt-1">
            Manage products, categories, pricing, weight, images, ingredients, stock, and visibility.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2"
        >
          <Plus size={16} />
          <span>Add Product</span>
        </button>
      </div>

      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden flex flex-col">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row gap-4 justify-between items-center bg-neutral-50 dark:bg-neutral-950/50">
          <div className="relative w-full sm:w-80">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              size={16}
            />
            <input
              type="text"
              placeholder="Search products..."
              className="w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg py-2 pl-10 pr-4 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors outline-none"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-44 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg px-3 py-2 text-sm outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse hidden md:table">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 text-xs font-bold uppercase tracking-widest text-neutral-500">
                <th className="p-4 w-14"></th>
                <th className="p-4">Product</th>
                <th className="p-4">Category</th>
                <th className="p-4">Price</th>
                <th className="p-4">Stock</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-500">
                    Loading products...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-neutral-500">
                    <Package size={32} className="mx-auto mb-3 opacity-30" />
                    <p>No products found.</p>
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product: any) => {
                  const meta = (product.ui_metadata as any) || {};
                  const thumb = resolveImageUrl(meta.image || product.images?.[0]);
                  const isActive = (product.status || "active").toLowerCase() === "active";
                  return (
                    <tr
                      key={product.id}
                      className="border-b border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors"
                    >
                      <td className="p-4">
                        <div className="w-10 h-10 rounded-lg bg-neutral-100 dark:bg-neutral-800 overflow-hidden border border-neutral-200 dark:border-neutral-700">
                          {thumb ? (
                            <img src={thumb} alt={product.name} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-full h-full p-2 text-neutral-400" />
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-neutral-900 dark:text-white">
                          {product.name}
                        </div>
                        <div className="text-xs text-neutral-500">
                          {meta.weight || (product.slug === "aloe-vera gel" ? "80 gm" : "—")}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="text-sm text-neutral-500">
                          {meta.category || meta.collection || "Soap"}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="text-sm font-medium">
                          {product.price > 0
                            ? `₹${new Intl.NumberFormat("en-IN").format(product.price)}`
                            : "TBA"}
                        </div>
                      </td>
                      <td className="p-4">
                        <div
                          className={`text-sm ${product.stock < 10 ? "text-rose-600 font-bold" : "text-neutral-500"}`}
                        >
                          {product.stock} in stock
                        </div>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex px-2 py-1 rounded-full text-[10px] uppercase tracking-widest font-medium border ${
                            isActive
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : "bg-neutral-500/10 text-neutral-500 border-neutral-500/20"
                          }`}
                        >
                          {product.status || "active"}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openEditModal(product)}
                            aria-label={`Edit ${product.name}`}
                            className="p-1.5 text-neutral-400 hover:text-blue-500 transition-colors rounded"
                          >
                            <Edit3 size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(product.id)}
                            aria-label={`Delete ${product.name}`}
                            className="p-1.5 text-neutral-400 hover:text-rose-500 transition-colors rounded"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Mobile Cards View */}
          <div className="md:hidden space-y-4 p-4">
            {filteredProducts.map((product: any) => {
              const meta = (product.ui_metadata as any) || {};
              const thumb = resolveImageUrl(meta.image || product.images?.[0]);
              return (
                <div
                  key={product.id}
                  className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 bg-white dark:bg-neutral-900 shadow-sm flex gap-4 items-start"
                >
                  <div className="w-16 h-16 rounded-lg bg-neutral-100 dark:bg-neutral-800 overflow-hidden border border-neutral-200 dark:border-neutral-700 flex-shrink-0">
                    {thumb ? (
                      <img src={thumb} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-full h-full p-3 text-neutral-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-neutral-900 dark:text-white truncate">
                      {product.name}
                    </div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      {meta.category || meta.collection || "Uncategorized"}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                      <span className="font-medium">
                        {product.price > 0
                          ? `₹${new Intl.NumberFormat("en-IN").format(product.price)}`
                          : "Price TBA"}
                      </span>
                      <span className="text-neutral-500">· {product.stock} in stock</span>
                    </div>
                  </div>
                  <button
                    onClick={() => openEditModal(product)}
                    aria-label={`Edit ${product.name}`}
                    className="p-2 text-neutral-400 hover:text-blue-500 rounded bg-neutral-50 dark:bg-neutral-800"
                  >
                    <Edit3 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white dark:bg-neutral-900 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl custom-scrollbar flex flex-col"
            >
              <div className="p-6 border-b border-neutral-200 dark:border-neutral-800 flex justify-between items-center sticky top-0 bg-white dark:bg-neutral-900 z-10">
                <h2 className="text-xl font-bold">
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </h2>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  aria-label="Close modal"
                  className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Product Name *</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="e.g. Rose Butterfly Blush"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Slug *</label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="e.g. rose-petals-soap"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Product Category</label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="Handmade Herbal Cold Process Soap"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Collection</label>
                    <select
                      value={collection}
                      onChange={(e) => setCollection(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    >
                      {collections.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="0 = TBA"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Weight / Size</label>
                    <input
                      type="text"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="e.g. 90g or 100 ml"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Stock</label>
                    <input
                      type="number"
                      min="0"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-sm font-medium mb-1">Visibility / Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    >
                      <option value="active">Active (Visible)</option>
                      <option value="draft">Draft</option>
                      <option value="inactive">Inactive (Hidden)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Packaging</label>
                    <input
                      type="text"
                      value={packaging}
                      onChange={(e) => setPackaging(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                      placeholder="e.g. Amber glass dropper bottle"
                    />
                  </div>
                  <label className="flex items-center gap-2 pb-2.5 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    Featured Product
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Short Tagline</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    placeholder="Concise subtitle for product cards"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Ingredients (comma or line separated)
                  </label>
                  <textarea
                    rows={3}
                    value={ingredientsText}
                    onChange={(e) => setIngredientsText(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    placeholder="Rose Petals, Sangu Poo, Carrot, Coconut Oil..."
                  />
                </div>

                <div className="space-y-3 border-t border-neutral-200 dark:border-neutral-800 pt-4">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-medium">Product Images</label>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImage}
                      className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      <UploadCloud size={14} />
                      {uploadingImage ? "Uploading..." : "Upload Image"}
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={primaryImage}
                    onChange={(e) => setPrimaryImage(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    placeholder="Primary image URL or local asset filename"
                  />
                  <textarea
                    rows={2}
                    value={galleryImages}
                    onChange={(e) => setGalleryImages(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg p-2.5 outline-none text-sm"
                    placeholder="Additional gallery image URLs (one per line)"
                  />
                </div>
              </div>
              <div className="p-6 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 mt-auto flex justify-end gap-3 sticky bottom-0">
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 font-medium text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={createProduct.isPending || updateProduct.isPending}
                  className="bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 px-6 py-2 rounded-lg font-medium disabled:opacity-50"
                >
                  {createProduct.isPending || updateProduct.isPending
                    ? "Saving..."
                    : "Save Product"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
