import { Accounts } from "./account";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import "./styles.css";

export const metadata = {
  title: "Green Guide | A better basket starts here",
  description:
    "Compare real grocery prices, find practical alternatives, and build a shopping list around your budget.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <Accounts>{children}</Accounts>
      </body>
    </html>
  );
}
