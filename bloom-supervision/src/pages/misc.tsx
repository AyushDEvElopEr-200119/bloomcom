import { Link } from "react-router-dom";
import { Button, Empty } from "@/components/ui";
export function NotFound() {
  return <div className="py-16"><Empty title="Page not found" body="This page doesn't exist or was moved." action={<Button to="/" variant="primary">Go to dashboard</Button>} /></div>;
}
export function Forbidden() {
  return <div className="py-16"><Empty title="You don't have access" body="Your role doesn't include this area. Ask a store owner to update your permissions." action={<Link to="/" className="font-semibold text-brand">Back to dashboard</Link>} /></div>;
}
