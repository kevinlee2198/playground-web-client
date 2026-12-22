import type {
  Messages,
  NamespaceKeys,
  NestedKeyOf,
  useTranslations,
} from "next-intl";

export type Translator<
  Namespace extends NamespaceKeys<Messages, NestedKeyOf<Messages>> = never,
> = ReturnType<typeof useTranslations<Namespace>>;
