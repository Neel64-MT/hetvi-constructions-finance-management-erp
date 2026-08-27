import { useMemo, useState } from 'react'
import { AlertTriangle, FolderTree, ListTree, Plus, Tag } from 'lucide-react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { useCollection } from '../data/hooks'
import { toOptions } from '../lib/refs'
import type {
  UnresolvedCategoryAlias,
  UnresolvedSubCategoryAlias,
} from '../api/bankEntryImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteMasters } from '../lib/permissions'
import { useToast } from './Toast'
import * as categoriesApi from '../api/resources/categories'
import * as subCategoriesApi from '../api/resources/subCategories'
import { syncMasterLookups } from '../data/masterLookupsSync'
import { getCollection, replaceCollection } from '../data/store'
import type { Category, SubCategory } from '../types'
import { ApiError } from '../api/client'
import { messageFromApi } from '../lib/apiErrors'

function displayAlias(alias: string): string {
  return alias.trim() ? alias : '(blank)'
}

function subKey(particularAlias: string, detailsAlias: string): string {
  return `${particularAlias.trim().toLowerCase()}::${detailsAlias.trim().toLowerCase()}`
}

interface BankEntryImportCategoryMappingProps {
  unresolvedCategories: UnresolvedCategoryAlias[]
  unresolvedSubCategories: UnresolvedSubCategoryAlias[]
  disabled?: boolean
  busy?: boolean
  onSubmit: (payload: {
    categoryMappings: Array<{ alias: string; categoryId: string }>
    subCategoryMappings: Array<{
      particularAlias: string
      alias: string
      categoryId: string
      subCategoryId: string
    }>
  }) => Promise<void>
}

export default function BankEntryImportCategoryMapping({
  unresolvedCategories,
  unresolvedSubCategories,
  disabled,
  busy,
  onSubmit,
}: BankEntryImportCategoryMappingProps) {
  const categories = useCollection('categories')
  const subCategories = useCollection('subCategories')
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteMasters(user)
  const activeCategories = categories.filter((c) => c.status === 'active')

  const [categorySelections, setCategorySelections] = useState<Record<string, string | null>>({})
  const [subSelections, setSubSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [createCategoryOpen, setCreateCategoryOpen] = useState(false)
  const [createCategoryAlias, setCreateCategoryAlias] = useState('')
  const [createCategoryName, setCreateCategoryName] = useState('')
  const [creatingCategory, setCreatingCategory] = useState(false)

  const [createSubOpen, setCreateSubOpen] = useState(false)
  const [createSubParticular, setCreateSubParticular] = useState('')
  const [createSubAlias, setCreateSubAlias] = useState('')
  const [createSubName, setCreateSubName] = useState('')
  const [createSubCategoryId, setCreateSubCategoryId] = useState<string | null>(null)
  const [creatingSub, setCreatingSub] = useState(false)

  const subsByParticular = useMemo(() => {
    const map = new Map<string, UnresolvedSubCategoryAlias[]>()
    for (const row of unresolvedSubCategories) {
      const list = map.get(row.particularAlias) ?? []
      list.push(row)
      map.set(row.particularAlias, list)
    }
    return map
  }, [unresolvedSubCategories])

  const resolveCategoryIdForParticular = (particularAlias: string, hint?: string): string | null => {
    const selected = categorySelections[particularAlias]
    if (selected) return selected
    if (hint) return hint
    return null
  }

  const assignCategory = (alias: string, categoryId: string) => {
    setCategorySelections((prev) => ({ ...prev, [alias]: categoryId }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[`cat:${alias}`]
      return next
    })
  }

  const assignSub = (particularAlias: string, detailsAlias: string, subCategoryId: string) => {
    const key = subKey(particularAlias, detailsAlias)
    setSubSelections((prev) => ({ ...prev, [key]: subCategoryId }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[`sub:${key}`]
      return next
    })
  }

  const ensureCategoryInStore = (category: Category) => {
    const current = getCollection('categories')
    if (current.some((c) => c.id === category.id)) return
    replaceCollection('categories', [...current, category])
  }

  const ensureSubInStore = (sub: SubCategory) => {
    const current = getCollection('subCategories')
    if (current.some((s) => s.id === sub.id)) return
    replaceCollection('subCategories', [...current, sub])
  }

  const openCreateCategory = (alias: string) => {
    if (!canCreate) {
      toast('You do not have permission to create categories', 'error')
      return
    }
    setCreateCategoryAlias(alias)
    setCreateCategoryName(alias.trim() || '')
    setCreateCategoryOpen(true)
  }

  const openCreateSub = (particularAlias: string, detailsAlias: string, categoryId: string | null) => {
    if (!canCreate) {
      toast('You do not have permission to create sub categories', 'error')
      return
    }
    if (!categoryId) {
      toast('Select an Expense Category first', 'warning')
      return
    }
    setCreateSubParticular(particularAlias)
    setCreateSubAlias(detailsAlias)
    setCreateSubName(detailsAlias.trim() || '')
    setCreateSubCategoryId(categoryId)
    setCreateSubOpen(true)
  }

  const createCategory = async () => {
    const name = createCategoryName.trim()
    if (!name) return
    setCreatingCategory(true)
    try {
      const created = await categoriesApi.createCategory({ name, status: 'active' })
      await syncMasterLookups()
      ensureCategoryInStore(created)
      assignCategory(createCategoryAlias, created.id)
      toast(`Created category ${name}`, 'success')
      setCreateCategoryOpen(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast('You do not have permission to create categories', 'error')
      } else {
        toast(messageFromApi(err, 'Could not create category'), 'error')
      }
    } finally {
      setCreatingCategory(false)
    }
  }

  const createSub = async () => {
    const name = createSubName.trim()
    const categoryId = createSubCategoryId
    if (!name || !categoryId) return
    setCreatingSub(true)
    try {
      const created = await subCategoriesApi.createSubCategory({
        categoryId,
        name,
        status: 'active',
      })
      await syncMasterLookups()
      ensureSubInStore(created)
      assignSub(createSubParticular, createSubAlias, created.id)
      toast(`Created sub category ${name}`, 'success')
      setCreateSubOpen(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast('You do not have permission to create sub categories', 'error')
      } else {
        toast(messageFromApi(err, 'Could not create sub category'), 'error')
      }
    } finally {
      setCreatingSub(false)
    }
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const categoryMappings: Array<{ alias: string; categoryId: string }> = []
    const subCategoryMappings: Array<{
      particularAlias: string
      alias: string
      categoryId: string
      subCategoryId: string
    }> = []

    for (const u of unresolvedCategories) {
      const categoryId = categorySelections[u.alias]
      if (!categoryId) {
        nextErrors[`cat:${u.alias}`] = 'Select an Expense Category'
        continue
      }
      categoryMappings.push({ alias: u.alias, categoryId })
    }

    for (const u of unresolvedSubCategories) {
      const key = subKey(u.particularAlias, u.alias)
      const subCategoryId = subSelections[key]
      const categoryId = resolveCategoryIdForParticular(u.particularAlias, u.categoryId)
      if (!categoryId) {
        nextErrors[`sub:${key}`] = 'Select an Expense Category first'
        continue
      }
      if (!subCategoryId) {
        nextErrors[`sub:${key}`] = 'Select an Expense Sub Category'
        continue
      }
      const sub = subCategories.find((s) => s.id === subCategoryId)
      if (sub && sub.categoryId !== categoryId) {
        nextErrors[`sub:${key}`] = 'Sub Category does not belong to the selected Category'
        continue
      }
      subCategoryMappings.push({
        particularAlias: u.particularAlias,
        alias: u.alias,
        categoryId,
        subCategoryId,
      })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    await onSubmit({ categoryMappings, subCategoryMappings })
  }

  if (unresolvedCategories.length === 0 && unresolvedSubCategories.length === 0) {
    return (
      <div className="muted" style={{ fontSize: 13 }}>
        All Expense Category and Sub Category values are mapped. Click Resume to continue the import.
      </div>
    )
  }

  const particularKeys = [
    ...new Set([
      ...unresolvedCategories.map((u) => u.alias),
      ...unresolvedSubCategories.map((u) => u.particularAlias),
    ]),
  ]

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          These values come from Excel: Particular → Expense Category, Details-T → Expense Sub Category
          (comma-separated Details-T values appear as separate rows).
          Map each missing value to an existing master or create a new one.
        </div>

        <div className="form-grid" style={{ gap: 16 }}>
          {particularKeys.map((particular) => {
            const catUnresolved = unresolvedCategories.find((u) => u.alias === particular)
            const subRows = subsByParticular.get(particular) ?? []
            const categoryId = resolveCategoryIdForParticular(
              particular,
              catUnresolved ? undefined : subRows[0]?.categoryId,
            )
            const subOptions = subCategories.filter(
              (s) => (s.status === 'active' || !s.status) && s.categoryId === categoryId,
            )

            return (
              <div
                key={particular}
                className="summary-box"
                style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>
                  Excel Particular → Expense Category: {displayAlias(particular)}
                </div>

                {catUnresolved && (
                  <Field
                    label={`Expense Category (from Particular “${displayAlias(catUnresolved.alias)}”)`}
                    required
                    error={errors[`cat:${catUnresolved.alias}`]}
                    full
                    hint={
                      catUnresolved.sampleRows?.length
                        ? `Sample Excel rows: ${catUnresolved.sampleRows.slice(0, 5).join(', ')}`
                        : 'Maps Excel Particular to Expense Category master'
                    }
                  >
                    <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                      <span className="row" style={{ alignItems: 'center' }} title="Map to category">
                        <Tag size={16} />
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <SearchSelect
                          options={toOptions(activeCategories, {
                            selectedId: categorySelections[catUnresolved.alias] ?? null,
                          })}
                          value={categorySelections[catUnresolved.alias] ?? null}
                          onChange={(v) => {
                            if (v) assignCategory(catUnresolved.alias, v)
                            else setCategorySelections((prev) => ({ ...prev, [catUnresolved.alias]: null }))
                          }}
                          placeholder="Select existing category…"
                          disabled={disabled || busy}
                          onCreateOption={canCreate ? () => openCreateCategory(catUnresolved.alias) : undefined}
                          createOptionLabel={() => `Create "${displayAlias(catUnresolved.alias)}"`}
                        />
                      </div>
                      {canCreate && (
                        <button
                          type="button"
                          className="btn"
                          disabled={disabled || busy}
                          title="Create new category"
                          onClick={() => openCreateCategory(catUnresolved.alias)}
                        >
                          <Plus size={16} /> New
                        </button>
                      )}
                    </div>
                  </Field>
                )}

                {subRows.map((sub) => {
                  const key = subKey(sub.particularAlias, sub.alias)
                  return (
                    <Field
                      key={key}
                      label={`Expense Sub Category (from Details-T “${displayAlias(sub.alias)}”)`}
                      required
                      error={errors[`sub:${key}`]}
                      full
                      hint={
                        sub.sampleRows?.length
                          ? `Sample Excel rows: ${sub.sampleRows.slice(0, 5).join(', ')}`
                          : categoryId
                            ? 'Maps this Details-T value to an Expense Sub Category under the category above (comma-separated Excel values are listed separately)'
                            : 'Select the Expense Category above first'
                      }
                    >
                      <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                        <span className="row" style={{ alignItems: 'center' }} title="Map to sub category">
                          <ListTree size={16} />
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <SearchSelect
                            options={toOptions(subOptions, { selectedId: subSelections[key] ?? null })}
                            value={subSelections[key] ?? null}
                            onChange={(v) => {
                              if (v) assignSub(sub.particularAlias, sub.alias, v)
                              else setSubSelections((prev) => ({ ...prev, [key]: null }))
                            }}
                            placeholder={
                              categoryId ? 'Select existing sub category…' : 'Select category first…'
                            }
                            disabled={disabled || busy || !categoryId}
                            onCreateOption={
                              canCreate && categoryId
                                ? () => openCreateSub(sub.particularAlias, sub.alias, categoryId)
                                : undefined
                            }
                            createOptionLabel={() => `Create "${displayAlias(sub.alias)}"`}
                          />
                        </div>
                        {canCreate && (
                          <button
                            type="button"
                            className="btn"
                            disabled={disabled || busy || !categoryId}
                            title="Create new sub category"
                            onClick={() => openCreateSub(sub.particularAlias, sub.alias, categoryId)}
                          >
                            <Plus size={16} /> New
                          </button>
                        )}
                      </div>
                    </Field>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      <button
        type="button"
        className="btn btn--primary"
        disabled={disabled || busy}
        onClick={() => void submit()}
      >
        {busy ? 'Saving…' : 'Apply mappings & resume'}
      </button>

      <Modal
        open={createCategoryOpen}
        title="Create Expense Category"
        subtitle={`For Excel Particular "${displayAlias(createCategoryAlias)}"`}
        onClose={() => setCreateCategoryOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setCreateCategoryOpen(false)} disabled={creatingCategory}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={creatingCategory || !createCategoryName.trim()}
              onClick={() => void createCategory()}
            >
              {creatingCategory ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        <Field label="Category Name" required>
          <input
            className="input"
            value={createCategoryName}
            onChange={(e) => setCreateCategoryName(e.target.value)}
            placeholder="Expense category name"
          />
        </Field>
      </Modal>

      <Modal
        open={createSubOpen}
        title="Create Expense Sub Category"
        subtitle={`For Excel Details-T "${displayAlias(createSubAlias)}"`}
        onClose={() => setCreateSubOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setCreateSubOpen(false)} disabled={creatingSub}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={creatingSub || !createSubName.trim() || !createSubCategoryId}
              onClick={() => void createSub()}
            >
              {creatingSub ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        <Field label="Sub Category Name" required>
          <input
            className="input"
            value={createSubName}
            onChange={(e) => setCreateSubName(e.target.value)}
            placeholder="Expense sub category name"
          />
        </Field>
        <div className="row" style={{ gap: 6, marginTop: 8, fontSize: 12.5, color: 'var(--muted)' }}>
          <FolderTree size={14} />
          Parent category is taken from the mapping above.
        </div>
      </Modal>
    </>
  )
}
