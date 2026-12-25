/**
 * The rows of a plant's own sheets: what a thing is called at the left, what
 * it is at the right, a hairline under both.
 *
 * They read like the facts on the plant's page, because that is what they are:
 * the same line, open to be changed. A short fixed set is printed in the row
 * and pressed there; a long one opens under it.
 */

import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '~/lib/cn'
import { Icon } from './Icon'

export const ROW_FACE = cn(
  'relative flex min-h-[54px] w-full items-center gap-3 border-b border-line-strong bg-transparent',
  'warm hover:border-ink-faint focus-within:border-ink',
)
export const ROW_VALUE = 'min-h-touch text-right text-body font-semibold text-ellipsis placeholder:font-medium'
/** A genus or an epithet, in the one face that says so. */
export const ROW_SPECIES = 'min-h-touch text-ellipsis font-species text-[1.1875rem] font-medium italic'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf'

export function RowLabel({ children, htmlFor, id }: { children: ReactNode; htmlFor?: string; id?: string }) {
  const look = 'shrink-0 text-ink-muted'
  return htmlFor ? (
    <label id={id} htmlFor={htmlFor} className={look}>
      {children}
    </label>
  ) : (
    <span id={id} className={look}>
      {children}
    </span>
  )
}

export function RowHint({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-label text-ink-muted text-pretty">{children}</p>
}

export function RowInput({
  label,
  unit,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; unit?: string }) {
  const id = useId()
  return (
    <div className={ROW_FACE}>
      <RowLabel htmlFor={id}>{label}</RowLabel>
      <input
        id={id}
        className={cn(
          'min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:font-medium placeholder:text-ink-faint',
          ROW_VALUE,
          className,
        )}
        {...rest}
      />
      {unit ? <span className="shrink-0 text-ink-muted">{unit}</span> : null}
    </div>
  )
}

/** A row that opens something: a list under it, or a calendar over it. */
export function RowButton({
  label,
  open,
  opens = 'below',
  onClick,
  children,
}: {
  label: string
  open: boolean
  opens?: 'below' | 'dialog'
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-haspopup={opens === 'dialog' ? 'dialog' : undefined}
      onClick={onClick}
      className={cn(ROW_FACE, 'text-left active:opacity-60', FOCUS)}
    >
      <RowLabel>{label}</RowLabel>{' '}
      <span className="min-w-0 flex-1 truncate text-right font-semibold">{children}</span>
      <Icon
        name="chevronDown"
        size={18}
        className={cn('shrink-0 transition-transform duration-200 ease-grow', open && opens === 'below' && 'rotate-180')}
      />
    </button>
  )
}

/**
 * A short fixed set, all of it in the row. The chosen one is heavier and
 * underlined in the brown of a nail. `clearable` lets it be unchosen: Trade
 * and Gift can both be left alone, and that is what bought is.
 */
export function RowOptions<T extends string>({
  label,
  options,
  value,
  onChange,
  clearable = false,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T | null) => void
  clearable?: boolean
}) {
  const id = useId()
  return (
    <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-3 border-b border-line-strong">
      <RowLabel id={id}>{label}</RowLabel>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="flex min-w-0 grow flex-wrap items-center justify-end gap-x-4"
      >
        {options.map((option) => {
          const on = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(on && clearable ? null : option.value)}
              className={cn(
                'min-h-touch min-w-touch border-y-[3px] border-t-transparent text-center',
                FOCUS,
                on ? 'border-b-nail font-semibold' : 'border-b-transparent hover:border-b-wood-edge',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Something that is simply true or not. */
export function RowCheck({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(ROW_FACE, 'text-left', FOCUS)}
    >
      <span className={cn('flex-1', checked ? 'font-semibold' : 'text-ink-muted')}>{label}</span>
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-sm border-[1.5px] border-ink-faint"
      >
        {checked ? <Icon name="check" size={17} className="stroke-[2.5]" /> : null}
      </span>
    </button>
  )
}

/** The name on its plate, written where it will be read. */
export function PlateInput({
  value,
  onChange,
  invalid,
}: {
  value: string
  onChange: (value: string) => void
  invalid?: boolean
}) {
  return (
    <label className="plate-field">
      <input
        aria-label="Name"
        aria-invalid={invalid || undefined}
        value={value}
        placeholder="Give it a name"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      <Icon name="edit" size={15} />
    </label>
  )
}
