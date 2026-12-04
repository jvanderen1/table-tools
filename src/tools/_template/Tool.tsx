import { Card, CardBody, CardHeader, Stack, Text } from "../../ui";

/** Replace this with the real interactive tool. */
export function TemplateTool() {
  return (
    <Stack gap={12}>
      <h1>New tool</h1>
      <Card>
        <CardHeader>Start here</CardHeader>
        <CardBody>
          <Text tone="secondary">
            Build the play aid from the components in src/ui. The design system is
            src/ui/README.md. Use usePersistentState for anything that should survive a
            refresh.
          </Text>
        </CardBody>
      </Card>
    </Stack>
  );
}
