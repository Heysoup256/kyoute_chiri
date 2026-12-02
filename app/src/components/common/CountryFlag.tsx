import { useState } from 'react';
import { COUNTRY_FLAG_META } from '../../utils/countryFlagsMeta';

interface CountryFlagProps {
  iso3: string | null | undefined;
  nameJa?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * 各国の国旗法・憲法規定に準拠した公式縦横比・色彩・形状のSVG国旗を表示する。
 * 矩形国旗は白地が背景に溶けないよう外側極細リングを付け、ネパール等の非矩形国旗はペナント形状のまま描画する。
 */
export function CountryFlag({ iso3, nameJa, size = 'md', className = '' }: CountryFlagProps) {
  const [failedIso3, setFailedIso3] = useState<string | null>(null);

  const key = iso3?.toUpperCase() ?? '';
  const meta = key ? COUNTRY_FLAG_META[key] : undefined;
  if (!meta || failedIso3 === key) {
    return null;
  }

  const label = nameJa?.trim() || key;
  const heightClass =
    size === 'xs'
      ? meta.nonRect
        ? 'h-4'
        : 'h-3.5'
      : size === 'sm'
        ? meta.nonRect
          ? 'h-[18px]'
          : 'h-4'
        : size === 'lg'
          ? 'h-6 md:h-7'
          : meta.nonRect
            ? 'h-5 md:h-6'
            : 'h-[18px] md:h-[22px]';

  const frameClass = meta.nonRect
    ? 'drop-shadow-[0_0_1px_rgba(15,23,42,0.4)]'
    : 'rounded-[1.5px] ring-1 ring-slate-900/15 shadow-2xs';

  const titleText =
    key === 'ATA'
      ? '南極条約旗（縦横比 2:3）'
      : `${label}の国旗・旗（縦横比 ${meta.ratio}）`;

  return (
    <img
      src={`${import.meta.env.BASE_URL}data/flags/${key}.svg`}
      alt={`${label}の旗`}
      title={titleText}
      width={meta.w}
      height={meta.h}
      loading="lazy"
      decoding="async"
      onError={() => setFailedIso3(key)}
      style={{ aspectRatio: `${meta.w} / ${meta.h}` }}
      className={`inline-block w-auto shrink-0 select-none align-middle ${heightClass} ${frameClass} ${className}`.trim()}
    />
  );
}
