import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@Renderer/components/atoms/Card";
import Heading from "@Renderer/components/atoms/Heading";
import { Slider } from "@Renderer/components/atoms/slider";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@Renderer/components/atoms/Tooltip";
import { IconInformation } from "@Renderer/components/atoms/icons";
import { SuperkeysType } from "@Renderer/types/superkeys";
import { KeymapDB } from "../../../api/keymap";

interface SuperkeyTimingProps {
  superkey: SuperkeysType | undefined;
  index: number;
  keymapDB: KeymapDB;
  updateTiming: (field: "minPrior" | "minHold", value: number) => void;
}

interface RowProps {
  title: string;
  tip: string;
  value: number;
  onChange: (value: number) => void;
}

const TimingRow = (props: RowProps) => {
  const { title, tip, value, onChange } = props;
  return (
    <div className="w-full mb-4">
      <div className="w-full flex gap-2">
        <Heading headingLevel={3} renderAs="paragraph-sm" className="flex items-center gap-2">
          {title}
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger className="[&_svg]:text-purple-100 [&_svg]:dark:text-purple-200">
                <IconInformation />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p className="text-left">{tip}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </Heading>
      </div>
      <div className="w-full flex gap-2 items-center">
        <div className="w-full flex items-center p-0">
          <Slider min={0} max={255} value={[value]} onValueChange={values => onChange(values[0])} />
        </div>
        <div className="flex min-w-20 p-0 text-center items-center justify-end">
          <span className="tagsfix">{value === 0 ? "global" : `${value} ms`}</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Timing of a single superkey.
 *
 * Both values live in the spare sixth action slot of the superkey map. A value
 * of zero leaves the global setting in use for that field. Only patched firmware
 * reads the slot, so on stock firmware these controls have no effect.
 */
const SuperkeyTiming = (props: SuperkeyTimingProps) => {
  const { superkey, index, keymapDB, updateTiming } = props;

  if (superkey === undefined) return null;

  const minPrior = superkey.minPrior ?? 0;
  const minHold = superkey.minHold ?? 0;

  // Name the superkey in the title. Most superkeys carry no name, and several
  // can look alike in the action boxes, so spell out which one is being edited.
  const actionLabel = (slot: number) => {
    const code = superkey.actions[slot];
    if (code === undefined || code === 1 || code === 0 || code === 65535) return "none";
    const parsed = keymapDB.parse(code);
    const parts = [parsed.extraLabel, parsed.label].filter(Boolean);
    return parts.join(" ") || String(code);
  };

  const title = `Superkey ${index}${superkey.name ? ` "${superkey.name}"` : ""}`;
  const summary = `tap ${actionLabel(0)}, hold ${actionLabel(1)}`;

  return (
    <Card className="mt-4" variant="default">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {`Timing of ${title}: ${summary}`}
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger className="[&_svg]:text-purple-100 [&_svg]:dark:text-purple-200">
                <IconInformation />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p className="text-left">
                  These two values apply to this Superkey alone. Set a slider to zero to use the global value from
                  Preferences instead. Requires firmware with the per-key timing patch.
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <TimingRow
          title="Minimum prior interval"
          tip="The gap to the previous keypress that is needed before the hold action is allowed. Lower this value if the hold action is unreachable in the middle of a word. Raise it if unwanted modifiers appear while typing fast."
          value={minPrior}
          onChange={value => updateTiming("minPrior", value)}
        />
        <TimingRow
          title="Minimum hold time"
          tip="The shortest hold that can win against a following key. Lower this value if a deliberate hold produces the tap action instead."
          value={minHold}
          onChange={value => updateTiming("minHold", value)}
        />
      </CardContent>
    </Card>
  );
};

export default SuperkeyTiming;
