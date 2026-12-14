// The boards' form well, shared by `UInput` and `USelectMenu`
const formWell = 'h-11 ps-3.5 text-[15px] bg-elevated hover:bg-elevated focus:bg-elevated hover:ring hover:ring-inset hover:ring-accented focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-inverted focus-visible:outline-none transition-shadow'

export default defineAppConfig({
  store: {
    shopName: 'Nuxt Shop Template',

    // The Medusa store locale of a language, when the store has several for it, like `{ fr: 'fr-CA' }`. A language
    // takes the store's first locale for it by default, see `modules/markets.ts`
    locales: {},

    collection: {
      perPage: 12,
      // Categories that are neither departments nor types, kept out of the type tabs and the mega menu, like a category
      // used only for merchandising. Departments are the categories the main menu links to, types are all the others
      hidden: ['featured', 'frontpage'],
      // The collection whose products the home page and the error page show, the newest products when the store has none
      // with this handle
      featured: 'featured'
    },

    filters: {
      // How many values each filter can list, the `limit` of its value facet on the search index, which returns 10
      // without one. Each covers every value of its field in a listing, or the rarest ones are left out:
      // `categories` every category of the products (departments and nested categories too, the type filter keeps the
      // types), `tags` every tag, `options` the values of every option together in one language, like Size and Color,
      // `onSale` true and false
      facets: {
        categories: 100,
        tags: 100,
        options: 100,
        onSale: 2
      },
      // Option values listed in this order in a filter, whatever their case, before the others, which follow in natural
      // order (`9` before `10`). The search index keeps no order of its own
      valueOrder: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']
    },

    // The colour of each colour option value, by its name in every language the store sells in, whatever its case. A
    // colour option shows swatches when every one of its values is here, its values as text otherwise. Any CSS
    // background works, like a gradient for a pattern
    swatches: {
      black: '#1c1c1c',
      noir: '#1c1c1c',
      white: '#f7f7f5',
      blanc: '#f7f7f5',
      grey: '#9a9a9a',
      gris: '#9a9a9a',
      blue: '#4f74b3',
      bleu: '#4f74b3',
      navy: '#1f2a44',
      marine: '#1f2a44',
      beige: '#d9c7a7',
      brown: '#6b4a32',
      marron: '#6b4a32',
      pink: '#e8b4c0',
      rose: '#e8b4c0',
      tortoise: 'linear-gradient(135deg, #3b2314 25%, #a8682a 50%, #3b2314 75%)',
      écaille: 'linear-gradient(135deg, #3b2314 25%, #a8682a 50%, #3b2314 75%)'
    }
  },

  ui: {
    colors: {
      primary: 'neutral',
      secondary: 'green',
      warning: 'amber',
      neutral: 'neutral'
    },

    container: {
      base: 'px-6 lg:px-6'
    },

    // Centered page title and intro shared by every inner page, 40px at every width like the boards
    pageHeader: {
      slots: {
        root: 'border-b-0 pt-12 pb-8 text-center',
        wrapper: 'block',
        headline: 'mb-3.5 justify-center text-[13px] font-normal text-muted',
        title: 'text-[40px]/[1.1] sm:text-[40px]/[1.1] font-medium text-balance',
        description: 'mx-auto max-w-130 text-[15px]/[1.6]'
      },
      variants: {
        title: {
          true: {
            description: 'mt-2.5'
          }
        }
      }
    },

    // A large status over a quiet title, sized to the content instead of the full height default
    error: {
      slots: {
        root: 'min-h-0 px-6 pt-28 pb-30',
        statusCode: 'font-heading text-7xl sm:text-8xl leading-none tracking-[-0.02em] font-medium text-highlighted',
        statusMessage: 'mt-3.5 text-xl/[1.4] sm:text-xl/[1.4] font-medium text-toned',
        message: 'mt-3 max-w-130 text-[15px]/[1.6] text-pretty',
        links: 'mt-9'
      }
    },

    breadcrumb: {
      slots: {
        link: 'text-[13px]',
        separatorIcon: 'size-3 text-muted'
      },
      variants: {
        active: {
          true: {
            link: 'font-normal'
          },
          false: {
            link: 'font-normal'
          }
        }
      }
    },

    empty: {
      slots: {
        root: 'py-16 sm:py-16 lg:py-16'
      },
      variants: {
        size: {
          md: {
            description: 'text-[15px]'
          }
        }
      },
      defaultVariants: {
        variant: 'naked'
      }
    },

    // Every status and count on the boards is a 24px pill
    badge: {
      variants: {
        size: {
          md: {
            base: 'h-6 px-2.5 rounded-full'
          }
        }
      },
      compoundVariants: [{
        color: 'neutral' as const,
        variant: 'soft' as const,
        class: 'text-toned'
      }]
    },

    card: {
      slots: {
        body: 'p-6'
      }
    },

    pageCard: {
      slots: {
        title: 'font-medium'
      },
      variants: {
        variant: {
          soft: {
            root: 'bg-elevated',
            description: 'text-muted'
          }
        }
      },
      compoundVariants: [{
        variant: 'soft' as const,
        to: true,
        class: {
          root: 'hover:bg-accented transition-colors duration-250'
        }
      }]
    },

    navigationMenu: {
      compoundVariants: [{
        // Side navigation like the policy pages: a soft fill on hover, the current page filled and medium
        orientation: 'vertical' as const,
        variant: 'pill' as const,
        class: {
          list: 'grid gap-0.5',
          label: 'mb-1.5 px-3 py-1.5 text-[13px] font-normal text-muted',
          link: 'px-3 py-2 font-normal before:inset-y-0 hover:before:bg-elevated'
        }
      }, {
        orientation: 'vertical' as const,
        variant: 'pill' as const,
        active: true,
        class: {
          link: 'font-medium'
        }
      }, {
        // Plain list of links like the mega menu side column, underlined on hover
        orientation: 'vertical' as const,
        variant: 'link' as const,
        class: {
          link: 'px-0 py-2.25 text-[15px]/[1.25] text-highlighted link-hover'
        }
      }, {
        // Underlined tab bar under a page header, used by the collection tabs and the account tabs
        orientation: 'horizontal' as const,
        variant: 'link' as const,
        highlight: true,
        class: {
          root: 'justify-center overflow-x-auto shadow-[inset_0_-1px_0_var(--ui-border)] scrollbar-none',
          list: 'gap-8',
          item: 'shrink-0 py-0',
          link: 'px-0 pt-3.5 pb-4 after:bottom-0 after:inset-x-0 after:h-0.5 after:rounded-none'
        }
      }]
    },

    // Edge to edge slides with 44px glass arrows inset 24px and bar dots, for the home hero and the product gallery
    // Each dot is a 24x44 button (40px wide when active) with its bar drawn by `before:`, and the negative margin keeps the bar where it was
    carousel: {
      slots: {
        prev: 'size-11 justify-center transition-opacity duration-250',
        next: 'size-11 justify-center transition-opacity duration-250',
        dots: 'gap-0',
        dot: 'relative size-auto w-6 h-11 -my-5 rounded-none bg-transparent focus-visible:outline-none transition-[width] duration-300 data-[state=active]:w-10 before:absolute before:inset-x-2 before:top-1/2 before:h-1 before:-translate-y-1/2 before:rounded-xs before:bg-inverted/25 before:outline-inverted/25 before:transition-[background-color] before:duration-300 focus-visible:before:outline-3'
      },
      variants: {
        active: {
          true: {
            dot: 'data-[state=active]:bg-transparent data-[state=active]:before:bg-inverted'
          }
        },
        orientation: {
          horizontal: {
            container: 'ms-0',
            item: 'ps-0',
            prev: 'start-6 sm:start-6',
            next: 'end-6 sm:end-6'
          }
        }
      }
    },

    // The board's form well: a 44px `bg-elevated` field with an inset ring on hover and focus
    input: {
      slots: {
        root: 'w-full'
      },
      compoundVariants: [{
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const,
        class: formWell
      }, {
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const,
        leading: true,
        class: 'ps-10'
      }],
      defaultVariants: {
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const
      }
    },

    selectMenu: {
      slots: {
        base: 'w-full',
        // The chevron turns while the menu is open, like the filter sections
        trailingIcon: 'transition-transform duration-200 group-data-[state=open]:rotate-180'
      },
      compoundVariants: [{
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const,
        class: formWell
      }, {
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const,
        leading: true,
        class: 'ps-10'
      }],
      defaultVariants: {
        color: 'neutral' as const,
        variant: 'soft' as const,
        size: 'xl' as const
      }
    },

    // Labels are toned on the account boards, the cart fields override them to the default ink
    formField: {
      slots: {
        label: 'text-toned',
        hint: 'text-[13px]'
      },
      variants: {
        orientation: {
          vertical: {
            container: 'mt-2'
          }
        }
      }
    },

    // Their close buttons are bare icons, outside the 40px icon only button size
    alert: {
      slots: {
        close: 'size-auto'
      }
    },

    toast: {
      slots: {
        close: 'size-auto'
      }
    },

    modal: {
      slots: {
        title: 'font-medium'
      },
      variants: {
        overlay: {
          true: {
            overlay: 'bg-inverted/42'
          }
        }
      }
    },

    drawer: {
      slots: {
        overlay: 'bg-inverted/42',
        title: 'font-medium'
      },
      compoundVariants: [{
        // Side panels like the cart and the filters: full height, square, a full width sheet on phones
        direction: ['left' as const, 'right' as const],
        inset: false,
        class: {
          content: 'w-full max-w-full rounded-none ring-0',
          container: 'p-0 gap-0 overflow-hidden'
        }
      }]
    },

    button: {
      variants: {
        variant: {
          glass: ''
        },
        size: {
          // Quiet 36px actions: filter chips, card actions, the note save button
          sm: {
            base: 'h-9 px-3.5 gap-1.5 text-[13px]',
            leadingIcon: 'size-3.5',
            trailingIcon: 'size-3.5'
          },
          lg: {
            leadingIcon: 'size-4',
            trailingIcon: 'size-4'
          },
          // The boards' 44px CTA
          xl: {
            base: 'h-11 px-6 text-sm gap-2 justify-center',
            leadingIcon: 'size-4',
            trailingIcon: 'size-4'
          }
        }
      },
      compoundVariants: [{
        color: 'primary' as const,
        variant: 'solid' as const,
        class: 'text-inverted bg-primary/86 hover:bg-primary active:bg-primary disabled:bg-primary/86 aria-disabled:bg-primary/86'
      }, {
        color: 'neutral' as const,
        variant: 'solid' as const,
        class: 'text-inverted bg-inverted/86 hover:bg-inverted active:bg-inverted disabled:bg-inverted/86 aria-disabled:bg-inverted/86'
      }, {
        color: 'neutral' as const,
        variant: 'ghost' as const,
        class: 'hover:bg-inverted/6 active:bg-inverted/6 data-[state=open]:bg-inverted/6'
      }, {
        // The boards' soft hover, #ebebeb on white
        color: 'neutral' as const,
        variant: 'soft' as const,
        class: 'hover:bg-inverted/8 active:bg-inverted/8 focus-visible:bg-inverted/8'
      }, {
        // 40px icon only buttons in the header, drawers, modals and cart lines
        size: 'md' as const,
        square: true,
        class: 'size-10 justify-center'
      }, {
        // 36px icon only buttons, like the GitHub link in the footer
        size: 'sm' as const,
        square: true,
        class: 'size-9 justify-center'
      }, {
        variant: 'glass' as const,
        class: 'text-highlighted bg-default/72 backdrop-blur-sm hover:bg-default/92 active:bg-default/92 disabled:bg-default/72 aria-disabled:bg-default/72 outline-inverted/25 focus-visible:outline-3'
      }, {
        // The quick add bar over product cards
        variant: 'glass' as const,
        block: true,
        class: 'h-10 bg-default/86 text-[13px] hover:bg-default active:bg-default hover:ring hover:ring-inset hover:ring-inverted/15'
      }]
    },

    // Reading style of the rich text of articles, pages and policies
    prose: {
      p: {
        base: 'my-0 mb-6 leading-[1.7]'
      },
      h2: {
        slots: {
          base: 'mt-14 mb-4 text-2xl/[1.3] font-medium text-balance'
        }
      },
      h3: {
        slots: {
          base: 'mt-10 mb-3 text-xl/[1.35] font-medium text-balance'
        }
      },
      h4: {
        slots: {
          base: 'mt-8 mb-2 text-lg font-medium'
        }
      },
      ul: {
        base: 'my-0 mb-6 ps-5.5 marker:text-dimmed'
      },
      ol: {
        base: 'my-0 mb-6 ps-5.5'
      },
      li: {
        base: 'my-0 mb-3 ps-1.5 leading-[1.7]'
      },
      strong: {
        base: 'font-medium text-highlighted'
      },
      a: {
        base: 'text-highlighted font-normal border-b-0 link-underline'
      },
      code: {
        base: 'px-1.5 py-0.5 text-[0.85em] font-normal rounded-sm',
        variants: {
          color: {
            neutral: 'border-0 bg-elevated text-highlighted'
          }
        }
      },
      th: {
        base: 'font-medium text-highlighted'
      },
      img: {
        slots: {
          base: 'rounded-lg'
        }
      }
    }
  }
})
