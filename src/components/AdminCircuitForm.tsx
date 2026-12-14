import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import type {
  CircuitCreateRequest,
  CircuitUpdateRequest,
  PatchEventsV1CircuitsByIdCircuitIdError,
  PostEventsV1CircuitsError,
} from '@/api/events';
import { AssetImage } from '@/components/AssetImage';
import { AssetPickerModal } from '@/components/AssetPickerModal';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useCreateCircuit,
  useGetCircuit,
  useUpdateCircuit,
  type Circuit,
  type CircuitStatus,
} from '@/hooks/useCircuits';
import {
  DEFAULT_CIRCUIT_POINTS,
  circuitPointsRowsToRecord,
  circuitPointsToRows,
} from '@/lib/circuitPoints';

const circuitPointsRowSchema = z.object({
  placement: z
    .number()
    .int('Placement must be a whole number.')
    .min(1, 'Placement must be at least 1.'),
  points: z
    .number()
    .int('Points must be a whole number.')
    .min(0, 'Points cannot be negative.'),
});

const circuitFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Name must be at least 3 characters.')
      .max(100, 'Name must be at most 100 characters.'),
    description: z
      .string()
      .max(1000, 'Description must be at most 1000 characters.'),
    logo: z.string().max(500, 'Logo URL must be at most 500 characters.'),
    rulesDoc: z
      .string()
      .max(500, 'Rules doc URL must be at most 500 characters.'),
    status: z.enum(['PLANNED', 'ACTIVE', 'COMPLETED']),
    startDate: z.string().min(1, 'Start date is required.'),
    endDate: z.string().min(1, 'End date is required.'),
    defaultPoints: z
      .array(circuitPointsRowSchema)
      .min(1, 'Add at least one placement.'),
  })
  .refine((values) => values.startDate < values.endDate, {
    message: 'Start date must be before end date.',
    path: ['endDate'],
  });

type CircuitFormValues = z.infer<typeof circuitFormSchema>;

type CircuitMutationError =
  | PostEventsV1CircuitsError
  | PatchEventsV1CircuitsByIdCircuitIdError;

// Temporary: widen until `bun run codegen` types `rulesDocLink` on the circuit
// request bodies.
type CircuitCreateBody = CircuitCreateRequest & { rulesDocLink?: string };
type CircuitUpdateBody = CircuitUpdateRequest & { rulesDocLink?: string };

interface AdminCircuitFormProps {
  mode: 'create' | 'edit';
  circuit?: Circuit;
  onSuccess?: (circuit: Circuit) => void;
}

function defaultCircuitFormValues(): CircuitFormValues {
  return {
    name: '',
    description: '',
    logo: '',
    rulesDoc: '',
    status: 'PLANNED',
    startDate: '',
    endDate: '',
    defaultPoints: DEFAULT_CIRCUIT_POINTS.map((row) => ({ ...row })),
  };
}

function circuitToFormValues(circuit: Circuit): CircuitFormValues {
  return {
    name: circuit.name,
    description: circuit.description ?? '',
    logo: circuit.imageName ?? '',
    // Temporary: cast until `bun run codegen` types `Circuit.rulesDocLink`.
    rulesDoc:
      (circuit as Circuit & { rulesDocLink?: string }).rulesDocLink ?? '',
    status: circuit.status,
    startDate: circuit.startDate.slice(0, 10),
    endDate: circuit.endDate.slice(0, 10),
    defaultPoints: circuitPointsToRows(circuit.defaultPoints),
  };
}

function toDateTime(date: string): string {
  return `${date}T00:00:00.000Z`;
}

export function AdminCircuitForm({
  mode,
  circuit,
  onSuccess,
}: AdminCircuitFormProps) {
  const createMutation = useCreateCircuit();
  const updateMutation = useUpdateCircuit();
  const { refetch: refetchCircuit } = useGetCircuit(circuit?.id);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [logoPickerOpen, setLogoPickerOpen] = useState(false);
  const [rulesPickerOpen, setRulesPickerOpen] = useState(false);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm<CircuitFormValues>({
    resolver: zodResolver(circuitFormSchema),
    defaultValues: defaultCircuitFormValues(),
    values: circuit ? circuitToFormValues(circuit) : undefined,
  });

  const pointsArray = useFieldArray({
    control: form.control,
    name: 'defaultPoints',
  });

  const pointsRows = useWatch({
    control: form.control,
    name: 'defaultPoints',
  });

  const hasDuplicatePlacements =
    new Set(pointsRows.map((row) => row.placement)).size !== pointsRows.length;

  const handleError = (error: CircuitMutationError) => {
    if (error.code === 'Conflict') {
      setErrorMessage('Circuit changed concurrently — refresh and retry.');
      void refetchCircuit();
      return;
    }
    setErrorMessage(error.message);
  };

  const onSubmit = (values: CircuitFormValues) => {
    setErrorMessage(null);
    const description = values.description.trim();
    const defaultPoints = circuitPointsRowsToRecord(values.defaultPoints);

    if (mode === 'create') {
      const body: CircuitCreateBody = {
        name: values.name,
        description: description || undefined,
        status: values.status,
        startDate: toDateTime(values.startDate),
        endDate: toDateTime(values.endDate),
        defaultPoints,
        imageName: values.logo || undefined,
        rulesDocLink: values.rulesDoc || undefined,
      };

      createMutation.mutate(
        { body },
        {
          onSuccess: (created) => {
            form.reset(defaultCircuitFormValues());
            onSuccess?.(created);
          },
          onError: handleError,
        },
      );
      return;
    }

    if (!circuit) {
      return;
    }

    const body: CircuitUpdateBody = {
      version: circuit.version,
      name: values.name,
      description,
      status: values.status,
      startDate: toDateTime(values.startDate),
      endDate: toDateTime(values.endDate),
      defaultPoints,
      // Send the (possibly empty) logo: the partial PATCH keeps omitted fields,
      // so an empty string is what clears it.
      imageName: values.logo,
      // Send the (possibly empty) rules doc for the same clearing semantics.
      rulesDocLink: values.rulesDoc,
    };

    updateMutation.mutate(
      {
        path: { circuitId: circuit.id },
        body,
      },
      {
        onSuccess: (updated) => onSuccess?.(updated),
        onError: handleError,
      },
    );
  };

  const nextPlacement =
    pointsRows.reduce((max, row) => Math.max(max, row.placement), 0) + 1;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6">
        {errorMessage && (
          <p role="alert" className="text-destructive text-sm">
            {errorMessage}
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Name</FormLabel>
                <FormControl>
                  <Input {...field} className="bg-white" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Status</FormLabel>
                <FormControl>
                  <Select
                    onValueChange={(value) =>
                      field.onChange(value as CircuitStatus)
                    }
                    value={field.value}
                  >
                    <SelectTrigger className="w-full bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PLANNED">Planned</SelectItem>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="COMPLETED">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea {...field} className="bg-white" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="logo"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Circuit Logo</FormLabel>
              <div className="flex gap-2">
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    className="bg-white"
                  />
                </FormControl>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLogoPickerOpen(true)}
                >
                  Browse Assets
                </Button>
              </div>
              {field.value ? (
                <AssetImage
                  key={field.value}
                  src={field.value}
                  alt="Circuit logo preview"
                  imageWidth={128}
                  imageFit="scale-down"
                  className="h-16 w-16 rounded border object-contain"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : null}
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="rulesDoc"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Rules Document (link)</FormLabel>
              <div className="flex gap-2">
                <FormControl>
                  <Input
                    {...field}
                    value={field.value ?? ''}
                    className="bg-white"
                  />
                </FormControl>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRulesPickerOpen(true)}
                >
                  Browse Assets
                </Button>
              </div>
              {field.value ? (
                <a
                  href={field.value}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 underline"
                >
                  Open rules document
                </a>
              ) : null}
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Date</FormLabel>
                <FormControl>
                  <Input {...field} type="date" className="bg-white" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>End Date</FormLabel>
                <FormControl>
                  <Input {...field} type="date" className="bg-white" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Default points</p>
              <p className="text-muted-foreground text-xs">
                Points awarded per finishing placement. Placements not listed
                score zero.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                pointsArray.append({ placement: nextPlacement, points: 0 })
              }
            >
              <Plus className="h-4 w-4" />
              Add placement
            </Button>
          </div>

          {pointsRows.length === 0 && (
            <p className="text-muted-foreground text-sm">
              Add at least one placement.
            </p>
          )}

          {pointsArray.fields.map((pointsField, index) => (
            <div
              key={pointsField.id}
              className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
            >
              <FormField
                control={form.control}
                name={`defaultPoints.${index}.placement`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Placement</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={1}
                        className="bg-white"
                        onChange={(event) =>
                          field.onChange(
                            event.target.value === ''
                              ? undefined
                              : event.target.valueAsNumber,
                          )
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name={`defaultPoints.${index}.points`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Points</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        min={0}
                        className="bg-white"
                        onChange={(event) =>
                          field.onChange(
                            event.target.value === ''
                              ? undefined
                              : event.target.valueAsNumber,
                          )
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="self-end"
                aria-label={`Remove placement ${index + 1}`}
                onClick={() => pointsArray.remove(index)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}

          {hasDuplicatePlacements && (
            <p className="text-muted-foreground text-xs">
              Duplicate placements: the last row wins.
            </p>
          )}

          {form.formState.errors.defaultPoints?.message && (
            <p className="text-destructive text-sm">
              {form.formState.errors.defaultPoints.message}
            </p>
          )}
        </div>

        <Button type="submit" disabled={isPending}>
          {isPending
            ? 'Submitting...'
            : mode === 'create'
              ? 'Create Circuit'
              : 'Save Changes'}
        </Button>
        <AssetPickerModal
          open={logoPickerOpen}
          onOpenChange={setLogoPickerOpen}
          onSelect={(url) =>
            form.setValue('logo', url, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
          folderPath="/Circuit-Logos"
          title="Select Circuit Logo"
        />
        <AssetPickerModal
          open={rulesPickerOpen}
          onOpenChange={setRulesPickerOpen}
          onSelect={(url) =>
            form.setValue('rulesDoc', url, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
          folderPath="/Rules-Docs"
          accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          title="Select Rules Document"
          mode="allFiles"
          uploadPrompt="Click to upload a document"
        />
      </form>
    </Form>
  );
}
