"use client";

import { FormEvent, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { slugify } from "@/lib/slugify";
import { getCatalogCategoryFilterPath, getCatalogProductCover } from "@/features/catalog/paths";
import {
  AdminDetailSkeleton,
  AdminMasterDetail,
  AdminSidebarCard,
  AdminSidebarEmpty,
  AdminSidebarSkeleton,
  adminSidebarMutedClass,
  adminSidebarTitleClass,
} from "@/features/admin/components/AdminMasterDetail";
import { useCatalogCategories } from "@/features/admin/hooks/useCatalogCategories";
import { useCatalogProducts } from "@/features/admin/hooks/useCatalogProducts";
import { getSupabaseImageUrl } from "@/lib/supabase-storage";
import type { CatalogCategory } from "@/features/catalog/types";

const initialForm = {
  name: "",
  slug: "",
  description: "",
  sort_order: 100,
  published: true,
  featured_product_id: null as string | null,
};

export function CatalogCategoriesTab() {
  const { categories, isLoading, isSaving, error, create, update, remove } = useCatalogCategories();
  const { products } = useCatalogProducts();
  const [form, setForm] = useState(initialForm);
  const [editingCategory, setEditingCategory] = useState<CatalogCategory | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  const canSubmit = useMemo(() => form.name.trim().length > 1, [form.name]);

  const categoryProducts = useMemo(() => {
    if (!editingCategory) return [];
    return products
      .filter((product) => product.categories.some((category) => category.id === editingCategory.id))
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  }, [editingCategory, products]);

  const selectedFeaturedProduct = useMemo(
    () => categoryProducts.find((product) => product.id === form.featured_product_id) ?? null,
    [categoryProducts, form.featured_product_id],
  );

  const selectedFeaturedCover = selectedFeaturedProduct
    ? getCatalogProductCover(selectedFeaturedProduct)
    : "";

  const closeEditor = () => {
    setForm(initialForm);
    setEditingCategory(null);
    setSlugTouched(false);
    setIsEditorOpen(false);
  };

  const startCreate = () => {
    setForm(initialForm);
    setEditingCategory(null);
    setSlugTouched(false);
    setIsEditorOpen(true);
  };

  const startEdit = (category: CatalogCategory, force = false) => {
    if (!force && editingCategory?.id === category.id && isEditorOpen) return;
    setEditingCategory(category);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      sort_order: category.sort_order,
      published: category.published,
      featured_product_id: category.featured_product_id ?? null,
    });
    setSlugTouched(true);
    setIsEditorOpen(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const featuredProductId =
      form.featured_product_id &&
      categoryProducts.some((product) => product.id === form.featured_product_id)
        ? form.featured_product_id
        : null;

    const payload = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      description: form.description.trim() || undefined,
      sort_order: Number(form.sort_order) || 100,
      published: form.published,
      featured_product_id: featuredProductId,
    };

    const saved = editingCategory
      ? await update({ ...payload, id: editingCategory.id })
      : await create(payload);
    if (!saved) return;
    startEdit(saved, true);
  };

  const onDelete = async (category: CatalogCategory) => {
    const ok = await remove(category.id);
    if (!ok) return;
    if (editingCategory?.id === category.id) closeEditor();
  };

  return (
    <AdminMasterDetail
      title="Product Categories"
      description="Reusable categories for catalog products. Products can belong to one or more categories."
      addLabel="Add Category"
      onAdd={startCreate}
      onBack={closeEditor}
      formId="admin-catalog-category-form"
      canSubmit={canSubmit}
      isSaving={isSaving}
      submitLabel={editingCategory ? "Save Changes" : "Add Category"}
      error={error}
      sidebar={
        isLoading ? (
          <AdminSidebarSkeleton />
        ) : categories.length === 0 ? (
          <AdminSidebarEmpty>No categories yet.</AdminSidebarEmpty>
        ) : (
          categories.map((category) => {
            const selected = isEditorOpen && editingCategory?.id === category.id;
            const featuredProduct = category.featured_product_id
              ? products.find((product) => product.id === category.featured_product_id)
              : null;
            return (
              <AdminSidebarCard key={category.id} selected={selected} onClick={() => startEdit(category)}>
                <div className="space-y-1.5 p-3">
                  <p className={adminSidebarTitleClass(selected)}>{category.name}</p>
                  <p className={`${adminSidebarMutedClass(selected)} break-all`}>
                    {getCatalogCategoryFilterPath(category.slug)}
                  </p>
                  {featuredProduct ? (
                    <p className={adminSidebarMutedClass(selected)}>
                      Thumbnail: {featuredProduct.name}
                    </p>
                  ) : null}
                  {category.description ? (
                    <p className={adminSidebarMutedClass(selected)}>{category.description}</p>
                  ) : null}
                  {!category.published ? <p className={adminSidebarMutedClass(selected)}>Draft</p> : null}
                </div>
              </AdminSidebarCard>
            );
          })
        )
      }
      detailTitle={!isEditorOpen ? "Category detail" : editingCategory ? "Edit Category" : "Add Category"}
      detailDescription={
        !isEditorOpen
          ? "Choose a category from the sidebar, or add a new one."
          : "Categories group catalog products and power storefront filters."
      }
      detailActions={
        isEditorOpen && editingCategory ? (
          <Button variant="outline" size="sm" type="button" onClick={() => void onDelete(editingCategory)}>
            <Trash2 className="mr-2 h-3.5 w-3.5" />
            Delete
          </Button>
        ) : null
      }
      isEditorOpen={isEditorOpen}
      skeleton={<AdminDetailSkeleton withImage={false} />}
    >
      <form id="admin-catalog-category-form" onSubmit={onSubmit} className="grid gap-4">
        <Input
          placeholder="Category name"
          value={form.name}
          onChange={(e) => {
            const name = e.target.value;
            setForm((current) => ({
              ...current,
              name,
              slug: slugTouched ? current.slug : slugify(name),
            }));
          }}
        />
        <Input
          placeholder="URL slug"
          value={form.slug}
          onChange={(e) => {
            setSlugTouched(true);
            setForm((current) => ({ ...current, slug: e.target.value }));
          }}
        />
        <textarea
          className="layer-1 rounded-md px-3 py-2 text-sm"
          placeholder="Description (optional)"
          rows={3}
          value={form.description}
          onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))}
        />
        <Input
          type="number"
          placeholder="Sort order"
          value={form.sort_order}
          onChange={(e) =>
            setForm((current) => ({ ...current, sort_order: Number(e.target.value) || 0 }))
          }
        />
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((current) => ({ ...current, published: e.target.checked }))}
          />
          Published on site
        </label>

        {editingCategory ? (
          <label className="grid gap-1.5 text-sm">
            <span className="text-muted-foreground">Homepage category thumbnail</span>
            <select
              className="layer-1 rounded-md px-3 py-2 text-sm"
              value={form.featured_product_id ?? ""}
              onChange={(e) =>
                setForm((current) => ({
                  ...current,
                  featured_product_id: e.target.value || null,
                }))
              }
            >
              <option value="">Automatic (first product by sort order)</option>
              {categoryProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                  {!product.published ? " (draft)" : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Choose which product image appears on the homepage category card. Other products in
              this category are still used as fallbacks if the image fails to load.
            </p>
            {categoryProducts.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Assign products to this category first, then pick a thumbnail product.
              </p>
            ) : null}
            {selectedFeaturedCover ? (
              <div className="mt-2 overflow-hidden rounded-md border border-border bg-muted">
                <img
                  src={getSupabaseImageUrl(selectedFeaturedCover, {
                    width: 480,
                    quality: 75,
                    resize: "contain",
                  })}
                  alt={selectedFeaturedProduct?.name ?? "Category thumbnail preview"}
                  className="mx-auto aspect-[4/3] max-h-40 w-full object-contain p-3"
                />
              </div>
            ) : null}
          </label>
        ) : null}
      </form>
    </AdminMasterDetail>
  );
}
