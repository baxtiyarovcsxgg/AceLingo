import { ArrowRight, BookOpen, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ComingSoon } from "@/components/patterns/coming-soon";
import { EmptyState } from "@/components/patterns/empty-state";
import { ErrorState } from "@/components/patterns/error-state";
import { LoadingState } from "@/components/patterns/loading-state";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

export const metadata: Metadata = { title: "UI · AceLingo" };

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function UiPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-12 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Components</h1>
          <p className="text-muted-foreground">
            shadcn/ui primitives themed with AceLingo tokens, and the shared state patterns.
          </p>
        </div>
        <ThemeSwitcher
          label="Theme"
          optionLabels={{ light: "Light", dark: "Dark", system: "System" }}
        />
      </header>

      <Section id="buttons" title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="brand">
            Start lesson <ArrowRight />
          </Button>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="link">Link</Button>
          <Button size="icon" variant="secondary" aria-label="Add">
            <Plus />
          </Button>
          <Button disabled>
            <Spinner /> Saving
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
        </div>
      </Section>

      <Section id="forms" title="Form fields">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="you@example.com" autoComplete="email" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="name-invalid">Display name</Label>
            <Input
              id="name-invalid"
              aria-invalid
              aria-describedby="name-invalid-error"
              defaultValue="x"
            />
            <p id="name-invalid-error" className="text-sm text-destructive">
              Use at least 2 characters.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="goal">Learning goal</Label>
            <Textarea id="goal" placeholder="What do you want to be able to do?" />
          </div>
        </div>
      </Section>

      <Section id="display" title="Cards, badges, progress">
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Japanese</CardTitle>
                <Badge>JLPT N4</Badge>
              </div>
              <CardDescription>About CEFR A2 · 12-day streak</CardDescription>
            </CardHeader>
            <CardContent>
              <Progress value={64} aria-label="Course progress" />
              <p className="text-sm text-muted-foreground">64% of N4 vocabulary reviewed</p>
            </CardContent>
            <CardFooter>
              <Button variant="brand">Continue</Button>
              <Button variant="ghost">Details</Button>
            </CardFooter>
          </Card>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge>Default</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="success">Completed</Badge>
              <Badge variant="warning">Due today</Badge>
              <Badge variant="destructive">Overdue</Badge>
            </div>
            <Separator />
            <Alert>
              <BookOpen />
              <AlertTitle>Daily goal</AlertTitle>
              <AlertDescription>15 minutes left to keep your streak.</AlertDescription>
            </Alert>
          </div>
        </div>
      </Section>

      <Section id="patterns" title="State patterns">
        <div className="grid gap-6 md:grid-cols-2">
          <EmptyState
            headingLevel="h3"
            title="No saved words yet"
            description="Words you save from lessons appear here for spaced review."
            action={<Button variant="secondary">Browse lessons</Button>}
          />
          <ErrorState
            headingLevel="h3"
            title="Couldn’t load your progress"
            description="Check your connection and try again."
            action={<Button variant="secondary">Try again</Button>}
          />
          <ComingSoon
            headingLevel="h3"
            badge="Coming soon"
            title="Korean C1"
            description="We publish a level only after its content is reviewed."
          />
          <div className="rounded-lg border bg-surface p-6">
            <LoadingState label="Loading recommendations" rows={4} />
          </div>
        </div>
      </Section>
    </main>
  );
}
